import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import { getManagedSchoolIds, getFellowIdByUserId } from "@/lib/scope";
import { checkPermission } from "@/lib/permissions";
import {
  validatePersonName,
  validateEmail,
  validateMobile,
  validateAadhaar,
  validateDateNotFuture,
  validateRequired,
  firstError,
  normalizeMobileForSave,
  normalizeEmailForSave,
  normalizePersonName,
  normalizeAadhaarForSave,
} from "@/lib/validation";
import { composeProfileAddress } from "@/lib/profileCompleteness";
import { generateStudentId } from "@/lib/studentId";
import { isProgramStaffRole } from "@/lib/roles";
import { getStudentAssessmentSummaries } from "@/lib/studentAssessmentSummary";


export async function GET(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "READ"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const gradeGroup = searchParams.get("gradeGroup");
    const schoolId = searchParams.get("schoolId");
    const fellowId = searchParams.get("fellowId");
    const session = searchParams.get("session");
    const includeAssessments = searchParams.get("assessments") === "1";

    const where = {};
    if (gradeGroup && gradeGroup !== "All Grades") where.gradeGroup = gradeGroup;
    if (schoolId && schoolId !== "All Schools") where.schoolId = schoolId;
    if (fellowId && fellowId !== "All Fellows") where.fellowId = fellowId;

    if (user.role.name === "FELLOW") {
      where.school = {
        fellows: {
          some: {
            fellow: { userId: user.id }
          }
        }
      };
    } else if (isProgramStaffRole(user?.role?.name)) {
      const managed = await getManagedSchoolIds(user.id);
      if (schoolId && schoolId !== "All Schools") {
        if (!managed.includes(schoolId)) where.schoolId = { in: [] };
      } else {
        where.schoolId = { in: managed };
      }
    }

    const students = await prisma.student.findMany({
      where,
      include: {
        school: {
          select: { id: true, name: true }
        },
        fellow: {
          select: { id: true, name: true }
        }
      },
      orderBy: { name: "asc" }
    });

    let data = students;
    if (includeAssessments && students.length) {
      const summaries = await getStudentAssessmentSummaries({
        students,
        source: "school",
        session,
      });
      data = students.map((student) => ({
        ...student,
        assessmentSummary: summaries[student.id] || null,
      }));
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Fetch students error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "education", "WRITE"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for education" }, { status: 403 });
    }

    const isPm = isProgramStaffRole(user?.role?.name);
    const isFellow = user.role.name === "FELLOW";

    const body = await req.json();
    const {
      studentId,
      name,
      dob,
      gender,
      email,
      phone,
      address,
      state,
      block,
      village,
      landmark,
      aadharNumber,
      grade,
      gradeGroup,
      district,
      attendance,
      guardianName,
      guardianPhone,
      guardianRelation,
      fatherName,
      fatherMobile,
      motherName,
      motherMobile,
      enrolmentDate,
      primaryLanguage,
      schoolId,
      fellowId
    } = body;

    const composedAddress = composeProfileAddress({ state, district, block, village }) || String(address || "").trim();

    const requiredMessage = firstError([
      validateRequired(name, "Full name"),
      validateRequired(schoolId, "Partner school"),
      validateRequired(dob, "Date of birth"),
      validateRequired(gender, "Gender"),
      validateRequired(grade, "Grade"),
      validateRequired(gradeGroup, "Grade group"),
      validateRequired(state, "State"),
      validateRequired(district, "District"),
      validateRequired(block, "Block"),
      validateRequired(village, "City / Village"),
      validateRequired(primaryLanguage, "Primary language"),
      validateRequired(fatherName, "Father's name"),
      validateRequired(fatherMobile, "Father's mobile"),
      validateRequired(motherName, "Mother's name"),
      validateRequired(composedAddress, "Address"),
      validateRequired(enrolmentDate, "Enrolment date"),
    ]);
    if (requiredMessage) {
      return NextResponse.json({ error: requiredMessage }, { status: 400 });
    }

    const validationMessage = firstError([
      validatePersonName(name, { required: true }),
      dob ? validateDateNotFuture(dob, { label: "Date of birth" }) : null,
      enrolmentDate ? validateDateNotFuture(enrolmentDate, { label: "Enrolment date" }) : null,
      validateMobile(phone),
      validateMobile(guardianPhone),
      validateMobile(fatherMobile, { required: true }),
      validateMobile(motherMobile),
      validateEmail(email),
      validatePersonName(guardianName),
      validatePersonName(fatherName, { required: true }),
      validatePersonName(motherName, { required: true }),
      validateAadhaar(aadharNumber, { required: false }),
    ]);
    if (validationMessage) {
      return NextResponse.json({ error: validationMessage }, { status: 400 });
    }

    let resolvedFellowId = fellowId;
    const cleanName = normalizePersonName(name);
    const cleanDob = new Date(dob);

    if (isPm) {
      const managed = await getManagedSchoolIds(user.id);
      if (!managed.includes(schoolId)) {
        return NextResponse.json(
          { error: "Forbidden: You can only add students to your assigned schools" },
          { status: 403 }
        );
      }
    }

    if (isFellow) {
      const fellowProfileId = await getFellowIdByUserId(user.id);
      if (!fellowProfileId) {
        return NextResponse.json({ error: "Forbidden: Fellow profile not found" }, { status: 403 });
      }
      const isAssigned = await prisma.fellowSchool.findFirst({
        where: { fellowId: fellowProfileId, schoolId },
        select: { id: true }
      });
      if (!isAssigned) {
        return NextResponse.json(
          { error: "Forbidden: You can only add students to your assigned schools" },
          { status: 403 }
        );
      }
      resolvedFellowId = fellowProfileId;
    }

    // Guard against accidental rapid double-submits, which used to create many
    // copies when the browser generated a fresh Student ID for each request.
    const recentDuplicate = await prisma.student.findFirst({
      where: {
        name: { equals: cleanName, mode: "insensitive" },
        schoolId,
        dob: cleanDob,
        createdAt: { gte: new Date(Date.now() - 2 * 60 * 1000) },
      },
      select: { id: true },
    });
    if (recentDuplicate) {
      return NextResponse.json(
        { error: "This student was already added moments ago. Refresh the list before adding again." },
        { status: 409 }
      );
    }

    const providedStudentId = studentId ? String(studentId).trim() : "";
    if (providedStudentId) {
      const existing = await prisma.student.findUnique({
        where: { studentId: providedStudentId },
        select: { id: true },
      });
      if (existing) {
        return NextResponse.json({ error: "A student with this Student ID already exists" }, { status: 409 });
      }
    }

    let student = null;
    for (let attempt = 0; attempt < 3 && !student; attempt += 1) {
      const resolvedStudentId = providedStudentId || (await generateStudentId());
      try {
        student = await prisma.student.create({
          data: {
            studentId: resolvedStudentId,
            name: cleanName,
            dob: cleanDob,
            gender,
            email: normalizeEmailForSave(email),
            phone: normalizeMobileForSave(phone),
            address: composedAddress,
            state: String(state).trim(),
            block: String(block).trim(),
            village: String(village).trim(),
            landmark: String(landmark || "").trim() || null,
            aadharNumber: normalizeAadhaarForSave(aadharNumber) || null,
            grade,
            gradeGroup,
            district: String(district).trim(),
            attendance: attendance ? parseFloat(attendance) : 0.0,
            guardianName: normalizePersonName(guardianName) || null,
            guardianPhone: normalizeMobileForSave(guardianPhone),
            guardianRelation: String(guardianRelation || "").trim() || null,
            fatherName: normalizePersonName(fatherName),
            fatherMobile: normalizeMobileForSave(fatherMobile),
            motherName: normalizePersonName(motherName),
            motherMobile: normalizeMobileForSave(motherMobile),
            enrolmentDate: new Date(enrolmentDate),
            primaryLanguage: String(primaryLanguage).trim(),
            schoolId,
            fellowId: resolvedFellowId
          }
        });
      } catch (err) {
        if (err.code === "P2002" && !providedStudentId) continue;
        if (err.code === "P2002") {
          return NextResponse.json({ error: "A student with this Student ID already exists" }, { status: 409 });
        }
        throw err;
      }
    }

    if (!student) {
      return NextResponse.json(
        { error: "Could not generate a unique Student ID. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, data: student }, { status: 201 });
  } catch (error) {
    console.error("Create student error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateUser } from "@/lib/auth";
import { checkPermission } from "@/lib/permissions";
import { hasLivelihoodRead, isLinkedBeneficiaryViewer, canEditBeneficiary } from "@/lib/beneficiaryAccess";
import { createLivestockWithGeneratedTag } from "@/lib/livestockTag";
import {
  validatePersonName,
  validateMobile,
  validateAadhaar,
  validatePan,
  validateVoterId,
  validateRationCard,
  validateBankAccount,
  validateIfsc,
  validateAmount,
  validateInteger,
  validateDateNotFuture,
  firstError,
  normalizeMobileForSave,
  normalizeAadhaarForSave,
  normalizePanForSave,
  normalizeVoterIdForSave,
  normalizeRationCardForSave,
  normalizeBankAccountForSave,
  normalizeIfscForSave,
} from "@/lib/validation";
import {
  buildDocumentRows,
  documentsToCreateData,
  getLegacyDocumentValue,
} from "@/lib/beneficiaryDocuments";
import { resolveParticipantVillage } from "@/lib/villageAssessmentServer";

async function resolveBeneficiaryId(id) {
  if (!id || id === "undefined" || id === "null") return null;

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (isUuid) return id;

  // 1. Try to find by enrolmentId (case-insensitive)
  const byEnrolment = await prisma.beneficiary.findFirst({
    where: { enrolmentId: { equals: id, mode: "insensitive" } }
  });
  if (byEnrolment) return byEnrolment.id;

  // 2. Try to find by name-based slug (casing and hyphen-insensitive)
  const decodedId = decodeURIComponent(id);
  const byNameDirect = await prisma.beneficiary.findFirst({
    where: { name: { equals: decodedId, mode: "insensitive" } }
  });
  if (byNameDirect) return byNameDirect.id;

  const name = decodedId.replace(/-/g, " ");
  const byName = await prisma.beneficiary.findFirst({
    where: { name: { equals: name, mode: "insensitive" } }
  });
  if (byName) return byName.id;

  return null;
}

export async function GET(req, { params }) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) {
      console.log("GET beneficiary auth error:", error);
      return error;
    }

    const { id } = await params;
    console.log("GET beneficiary request for id:", id);
    const beneficiaryId = await resolveBeneficiaryId(id);
    console.log("GET beneficiary resolved id:", beneficiaryId);

    if (!beneficiaryId) {
      console.log("GET beneficiary not found in DB for name/id:", id);
      return NextResponse.json({ error: "Participant not found" }, { status: 404 });
    }

    const fullAccess = await hasLivelihoodRead(user);
    if (!fullAccess && !(await isLinkedBeneficiaryViewer(user, beneficiaryId))) {
      return NextResponse.json(
        { error: "Forbidden: This participant is not linked to one of your students" },
        { status: 403 }
      );
    }

    const beneficiary = await prisma.beneficiary.findUnique({
      where: { id: beneficiaryId },
      include: {
        familyMembers: true,
        documents: {
          orderBy: { type: "asc" },
        },
        livestock: {
          include: {
            healthLogs: {
              orderBy: { checkupDate: "desc" }
            }
          }
        },
        schemeEnrollments: {
          include: {
            scheme: true
          }
        },
        goatRearingDetails: {
          include: {
            goatRearingProgram: true,
            events: {
              orderBy: { eventDate: "desc" }
            }
          }
        },
        sugarcaneDetails: {
          include: {
            sugarcaneProgram: true
          }
        },
        livelihoodDetails: {
          include: {
            program: {
              include: { components: { orderBy: { order: "asc" } } },
            },
            events: {
              orderBy: { eventDate: "desc" }
            }
          },
          orderBy: { enrolledAt: "desc" }
        },
        students: {
          select: { id: true, name: true, studentId: true, grade: true, schoolId: true, isMigrated: true }
        },
        migrationRecords: {
          orderBy: { migrationDate: "desc" }
        }
      }
    });

    if (!fullAccess) {
      // Linked-student viewers get the household profile without identity or bank documents.
      return NextResponse.json({
        success: true,
        data: {
          ...beneficiary,
          aadhar: null,
          panCard: null,
          voterId: null,
          rationCard: null,
          bankName: null,
          bankAccountNo: null,
          bankIfsc: null,
          documents: (beneficiary.documents || []).map((document) => ({
            ...document,
            identifier: null,
            identifier2: null,
            details: null,
          })),
        },
        access: { restricted: true },
      });
    }

    const editable = await canEditBeneficiary(user, beneficiaryId);
    return NextResponse.json({ success: true, data: { ...beneficiary, editable } });
  } catch (error) {
    console.error("Fetch beneficiary detail error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(req, { params }) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;

    if (!(await checkPermission(user, "dashboard", "livelihood", "WRITE"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for livelihood" }, { status: 403 });
    }

    const { id } = await params;
    const beneficiaryId = await resolveBeneficiaryId(id);

    if (!beneficiaryId) {
      return NextResponse.json({ error: "Participant not found" }, { status: 404 });
    }

    if (!(await canEditBeneficiary(user, beneficiaryId))) {
      return NextResponse.json({ error: "Forbidden: You are not assigned to this participant's program" }, { status: 403 });
    }

    const body = await req.json();

    const validationMessage = firstError([
      body.name !== undefined ? validatePersonName(body.name, { required: true }) : null,
      body.dob ? validateDateNotFuture(body.dob, { label: "Date of birth" }) : null,
      validateMobile(body.mobNumber),
      validateMobile(body.emergencyContact),
      validateAadhaar(body.aadhar),
      validatePan(body.panCard),
      validateVoterId(body.voterId),
      validateRationCard(body.rationCard),
      validateBankAccount(body.bankAccountNo),
      validateIfsc(body.bankIfsc),
      validateAmount(body.monthlyIncome, { min: 0 }),
      body.householdSize !== undefined ? validateInteger(body.householdSize, { min: 1, max: 20 }) : null,
    ]);
    if (validationMessage) {
      return NextResponse.json({ error: validationMessage }, { status: 400 });
    }

    let resolvedVillage;
    if (body.village !== undefined) {
      const currentVillage = await prisma.beneficiary.findUnique({
        where: { id: beneficiaryId },
        select: { village: true },
      });
      const villageResult = await resolveParticipantVillage(body.village, {
        legacyVillage: currentVillage?.village,
      });
      if (villageResult.error) {
        return NextResponse.json({ error: villageResult.error }, { status: 400 });
      }
      resolvedVillage = villageResult.value;
    }

    const documentResult = buildDocumentRows(body.documents);
    if (documentResult.error) {
      return NextResponse.json({ error: documentResult.error }, { status: 400 });
    }
    const documentRows = documentResult.rows;
    const providedDocumentTypes = new Set(
      (Array.isArray(body.documents) ? body.documents : []).map((document) => document?.type)
    );
    const legacyDocumentOr = (type, fallback) =>
      providedDocumentTypes.has(type) ? getLegacyDocumentValue(documentRows, type) : fallback;

    const result = await prisma.$transaction(async (tx) => {
      // 1. Update main Beneficiary details
      const updated = await tx.beneficiary.update({
        where: { id: beneficiaryId },
        data: {
          enrolmentId: body.enrolmentId,
          name: body.name !== undefined ? body.name.trim() : undefined,
          dob: body.dob !== undefined ? (body.dob ? new Date(body.dob) : null) : undefined,
          panCard: legacyDocumentOr(
            "PAN",
            body.panCard !== undefined ? normalizePanForSave(body.panCard) : undefined
          ),
          aadhar: legacyDocumentOr(
            "AADHAAR",
            body.aadhar !== undefined ? normalizeAadhaarForSave(body.aadhar) : undefined
          ),
          voterId: legacyDocumentOr(
            "VOTER_ID",
            body.voterId !== undefined ? normalizeVoterIdForSave(body.voterId) : undefined
          ),
          rationCard: legacyDocumentOr(
            "RATION_CARD",
            body.rationCard !== undefined ? normalizeRationCardForSave(body.rationCard) : undefined
          ),
          mobNumber: body.mobNumber !== undefined ? normalizeMobileForSave(body.mobNumber) : undefined,
          emergencyContact: body.emergencyContact !== undefined ? normalizeMobileForSave(body.emergencyContact) : undefined,
          gender: body.gender,
          resilienceScore: body.resilienceScore !== undefined ? parseInt(body.resilienceScore) : undefined,
          annualIncome: body.annualIncome !== undefined
            ? (body.annualIncome !== null && body.annualIncome !== "" ? parseFloat(body.annualIncome) : null)
            : undefined,
          monthlyIncome: body.monthlyIncome !== undefined
            ? (body.monthlyIncome !== null && body.monthlyIncome !== "" ? parseFloat(body.monthlyIncome) : null)
            : undefined,
          caste: body.caste,
          religion: body.religion,
          address: body.address,
          landmark: body.landmark,
          state: body.state,
          district: body.district,
          block: body.block,
          ward: body.ward,
          village: resolvedVillage !== undefined ? resolvedVillage : undefined,
          householdSize: body.householdSize !== undefined ? parseInt(body.householdSize) : undefined,
          primaryIncomeType: body.primaryIncomeType,
          tier: body.tier,
          bankName: body.bankName,
          bankAccountNo: body.bankAccountNo !== undefined ? normalizeBankAccountForSave(body.bankAccountNo) : undefined,
          bankIfsc: body.bankIfsc !== undefined ? normalizeIfscForSave(body.bankIfsc) : undefined,
          isMigrated: body.isMigrated !== undefined ? Boolean(body.isMigrated) : undefined
        }
      });

      // 1.4 Replace the document registry when it was supplied.
      if (documentRows) {
        await tx.beneficiaryDocument.deleteMany({ where: { beneficiaryId } });
        const createData = documentsToCreateData(documentRows).map((document) => ({
          ...document,
          beneficiaryId,
        }));
        if (createData.length > 0) {
          await tx.beneficiaryDocument.createMany({ data: createData });
        }
      }

      // 1.5 Update Scheme Enrollments if provided
      if (body.schemes) {
        await tx.schemeEnrollment.deleteMany({ where: { beneficiaryId } });
        for (const nameOrId of body.schemes) {
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(nameOrId);
          if (isUuid) {
            await tx.schemeEnrollment.create({
              data: { beneficiaryId, schemeId: nameOrId }
            });
          } else {
            const schemeObj = await tx.scheme.findFirst({
              where: { name: { equals: nameOrId, mode: "insensitive" } }
            });
            if (schemeObj) {
              await tx.schemeEnrollment.create({
                data: { beneficiaryId, schemeId: schemeObj.id }
              });
            } else {
              const newScheme = await tx.scheme.create({
                data: { name: nameOrId }
              });
              await tx.schemeEnrollment.create({
                data: { beneficiaryId, schemeId: newScheme.id }
              });
            }
          }
        }
      }

      // 2. Nested Family Members Update
      if (body.familyMembers) {
        await tx.familyMember.deleteMany({ where: { beneficiaryId } });
        if (body.familyMembers.length > 0) {
          await tx.familyMember.createMany({
            data: body.familyMembers.map(m => ({
              beneficiaryId,
              name: m.name,
              relation: m.relation,
              dob: m.dob ? new Date(m.dob) : null,
              contactInfo: m.contactInfo
            }))
          });
        }
      }

      // 3. Nested Livestock Update
      if (body.livestock) {
        await tx.livestock.deleteMany({ where: { beneficiaryId } });
        for (const l of body.livestock) {
          if (!l.animalType) continue;
          await createLivestockWithGeneratedTag(tx, {
            beneficiaryId,
            tagNumber: l.tagNumber || null,
            animalType: l.animalType,
            breed: l.breed || null,
            ageMonths: l.ageMonths ? parseInt(l.ageMonths) : null,
            healthStatus: l.healthStatus || "Healthy",
          });
        }
      }

      // Assignments are managed individually via the Program Detail pages and their specific assignment API endpoints.

      return updated;
    });

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    console.error("Update beneficiary error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  try {
    const { user, error } = await authenticateUser(req);
    if (error) return error;
    if (user.role?.name !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only the Executive Director can delete records" },
        { status: 403 }
      );
    }


    if (!(await checkPermission(user, "dashboard", "livelihood", "WRITE"))) {
      return NextResponse.json({ error: "Forbidden: Insufficient permissions for livelihood" }, { status: 403 });
    }

    const { id } = await params;
    const beneficiaryId = await resolveBeneficiaryId(id);

    if (!beneficiaryId) {
      return NextResponse.json({ error: "Participant not found" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      // 1. Delete associated details (one-to-one)
      await tx.beneficiaryGoatRearing.deleteMany({
        where: { beneficiaryId }
      });
      await tx.beneficiarySugarcane.deleteMany({
        where: { beneficiaryId }
      });
      // Delete unified livelihood details (cascades to events)
      await tx.beneficiaryLivelihood.deleteMany({
        where: { beneficiaryId }
      });

      // 2. Delete livestock details
      await tx.livestock.deleteMany({
        where: { beneficiaryId }
      });

      // 3. Delete family members
      await tx.familyMember.deleteMany({
        where: { beneficiaryId }
      });

      // 4. Delete scheme enrollments
      await tx.schemeEnrollment.deleteMany({
        where: { beneficiaryId }
      });

      // 5. Delete beneficiary record
      await tx.beneficiary.delete({
        where: { id: beneficiaryId }
      });
    });

    return NextResponse.json({ success: true, message: "Participant profile deleted successfully" });
  } catch (error) {
    console.error("Delete beneficiary error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

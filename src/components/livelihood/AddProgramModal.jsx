"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { useMemo, useState } from "react";
import { useAuth } from "@/lib/useAuth";
import { useLivelihoodTypes } from "@/lib/useLivelihoodTypes";
import { useToast } from "@/context/ToastContext";
import Modal from "@/components/ui/Modal";

const inputCls =
  "px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface font-sans";
const labelCls = "text-xs font-semibold text-on-surface-variant uppercase tracking-wide";

export const PROGRAM_NAME_MAX_WORDS = 10;
export const PROGRAM_NAME_MAX_CHARS = 80;
export const PROGRAM_DESC_MAX_WORDS = 50;
export const PROGRAM_DESC_MAX_CHARS = 300;

export function countProgramWords(value) {
  return (value || "").trim().split(/\s+/).filter(Boolean).length;
}

export function validateProgramText(name, description) {
  const trimmedName = (name || "").trim();
  if (!trimmedName) return "Program name is required";
  if (trimmedName.length > PROGRAM_NAME_MAX_CHARS) {
    return `Program name must be ${PROGRAM_NAME_MAX_CHARS} characters or fewer`;
  }
  if (countProgramWords(trimmedName) > PROGRAM_NAME_MAX_WORDS) {
    return `Program name must be ${PROGRAM_NAME_MAX_WORDS} words or fewer`;
  }
  const trimmedDescription = (description || "").trim();
  if (trimmedDescription.length > PROGRAM_DESC_MAX_CHARS) {
    return `Description must be ${PROGRAM_DESC_MAX_CHARS} characters or fewer`;
  }
  if (countProgramWords(trimmedDescription) > PROGRAM_DESC_MAX_WORDS) {
    return `Description must be ${PROGRAM_DESC_MAX_WORDS} words or fewer`;
  }
  return "";
}

function Counter({ current, max, unit, over }) {
  return (
    <span
      className={`text-[11px] font-semibold tabular-nums ${
        over ? "text-error" : "text-on-surface-variant"
      }`}
    >
      {current}/{max} {unit}
    </span>
  );
}

function TypeGroup({ title, types, selected, targets, onToggle, onTarget }) {
  if (types.length === 0) return null;
  return (
    <div className="space-y-2">
      <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">{title}</p>
      <div className="grid gap-2">
        {types.map((type) => {
          const checked = selected.includes(type.key);
          return (
            <div
              key={type.key}
              className={`rounded-lg border px-3 py-2 transition-colors ${
                checked
                  ? "border-primary/40 bg-primary/5"
                  : "border-outline-variant/30 bg-transparent"
              }`}
            >
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(type.key)}
                  className="mt-1 accent-[var(--color-primary,#0f766e)]"
                />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                    <span className="material-symbols-outlined text-base text-primary">
                      {type.icon || "category"}
                    </span>
                    {type.label}
                  </span>
                  {type.description && (
                    <span className="block text-[11px] text-on-surface-variant mt-0.5">
                      {type.description}
                    </span>
                  )}
                </span>
              </label>
              {checked && (
                <div className="mt-2 pl-7 flex items-center gap-2">
                  <label className="text-[11px] text-on-surface-variant">Target</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={targets[type.key] ?? ""}
                    onChange={(e) => onTarget(type.key, e.target.value)}
                    placeholder={`e.g. 25 ${type.programTargetUnit || "units"}`}
                    className="w-40 px-3 py-1.5 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface text-sm"
                  />
                  <span className="text-[11px] text-on-surface-variant">
                    {type.programTargetUnit || "units"}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AddProgramModal({ category, onClose, onCreated }) {
  const { token } = useAuth();
  const toast = useToast();
  const { getTypesByCategory } = useLivelihoodTypes(token);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState([]);
  const [targets, setTargets] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const farmTypes = getTypesByCategory("FARM");
  const nonFarmTypes = getTypesByCategory("NON_FARM");

  const visibleTypes = useMemo(() => {
    if (category === "MIXED") return [...farmTypes, ...nonFarmTypes];
    return getTypesByCategory(category);
  }, [category, farmTypes, nonFarmTypes, getTypesByCategory]);

  const nameWords = countProgramWords(name);
  const descWords = countProgramWords(description);
  const nameOver = nameWords > PROGRAM_NAME_MAX_WORDS;
  const descOver =
    descWords > PROGRAM_DESC_MAX_WORDS || description.length > PROGRAM_DESC_MAX_CHARS;

  const toggleType = (key) => {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
    setError("");
  };

  const setTarget = (key, value) => {
    setTargets((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const textError = validateProgramText(name, description);
    if (textError) {
      setError(textError);
      return;
    }
    if (selected.length === 0) {
      setError("Select at least one program type");
      return;
    }

    if (category === "MIXED") {
      const hasFarm = selected.some((key) => farmTypes.some((t) => t.key === key));
      const hasNonFarm = selected.some((key) => nonFarmTypes.some((t) => t.key === key));
      if (!hasFarm || !hasNonFarm) {
        setError("An integrated program must include at least one Farm and one Non-Farm type");
        return;
      }
    }

    setSaving(true);
    try {
      const headers = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const res = await fetch("/api/livelihood/programs", {
        method: "POST",
        headers,
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          components: selected.map((typeKey) => ({
            typeKey,
            target: targets[typeKey] === "" ? null : targets[typeKey] ?? null,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Failed to create program");
        return;
      }
      toast.success("Program created");
      onCreated?.(json.data);
      onClose?.();
    } catch (err) {
      console.error("Create program error:", err);
      setError("Failed to create program. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const heading =
    category === "MIXED"
      ? "Add Integrated Program"
      : `Add ${category === "FARM" ? "Farm" : "Non-Farm"} Program`;

  return (
    <Modal
      title={heading}
      subtitle="Select one or more activity types for this program."
      onClose={onClose}
      size="md"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
          <ModalActionButton
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-outline-variant text-on-surface text-sm font-semibold hover:bg-surface-container transition-colors cursor-pointer bg-transparent"
          >
            Cancel
          </ModalActionButton>
          <ModalActionButton
            type="submit"
            form="add-program-form"
            disabled={saving || nameOver || descOver}
            className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold hover:bg-primary-container transition-colors cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? "Creating..." : "Create Program"}
          </ModalActionButton>
        </div>
      }
    >
      <form id="add-program-form" onSubmit={handleSubmit} className="space-y-4 text-sm">
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <label className={labelCls}>
              Program Name <span className="text-error">*</span>
            </label>
            <Counter
              current={nameWords}
              max={PROGRAM_NAME_MAX_WORDS}
              unit="words"
              over={nameOver}
            />
          </div>
          <input
            type="text"
            required
            maxLength={PROGRAM_NAME_MAX_CHARS}
            placeholder="e.g. Kalgachia Integrated Livelihood 2026"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputCls}
          />
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] ${nameOver ? "text-error font-semibold" : "text-on-surface-variant"}`}>
              {nameOver
                ? `Shorten the name to ${PROGRAM_NAME_MAX_WORDS} words or fewer.`
                : `Up to ${PROGRAM_NAME_MAX_WORDS} words.`}
            </span>
            <Counter
              current={name.length}
              max={PROGRAM_NAME_MAX_CHARS}
              unit="chars"
              over={name.length > PROGRAM_NAME_MAX_CHARS}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <label className={labelCls}>Description</label>
            <Counter
              current={descWords}
              max={PROGRAM_DESC_MAX_WORDS}
              unit="words"
              over={descWords > PROGRAM_DESC_MAX_WORDS}
            />
          </div>
          <textarea
            placeholder="Describe program details..."
            value={description}
            maxLength={PROGRAM_DESC_MAX_CHARS}
            onChange={(e) => setDescription(e.target.value)}
            className={`${inputCls} resize-none`}
            rows="3"
          />
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] ${descOver ? "text-error font-semibold" : "text-on-surface-variant"}`}>
              {descOver
                ? `Shorten the description to ${PROGRAM_DESC_MAX_WORDS} words or fewer.`
                : `Up to ${PROGRAM_DESC_MAX_WORDS} words.`}
            </span>
            <Counter
              current={description.length}
              max={PROGRAM_DESC_MAX_CHARS}
              unit="chars"
              over={description.length > PROGRAM_DESC_MAX_CHARS}
            />
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <label className={labelCls}>Program Types</label>
          {category === "MIXED" ? (
            <>
              <TypeGroup
                title="Farm"
                types={farmTypes}
                selected={selected}
                targets={targets}
                onToggle={toggleType}
                onTarget={setTarget}
              />
              <TypeGroup
                title="Non-Farm"
                types={nonFarmTypes}
                selected={selected}
                targets={targets}
                onToggle={toggleType}
                onTarget={setTarget}
              />
            </>
          ) : (
            <TypeGroup
              title={`${category === "FARM" ? "Farm" : "Non-Farm"} activities`}
              types={visibleTypes}
              selected={selected}
              targets={targets}
              onToggle={toggleType}
              onTarget={setTarget}
            />
          )}
        </div>

        {error && <p className="text-xs font-medium text-error">{error}</p>}
      </form>
    </Modal>
  );
}

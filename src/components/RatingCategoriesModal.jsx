"use client";

import { ModalActionButton } from "@/components/ui/ModalActions";
import { useState } from "react";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import Modal from "@/components/ui/Modal";

const inputClass =
  "w-full px-4 py-2 border rounded-lg focus:outline-none focus:border-primary border-outline-variant bg-transparent text-on-surface text-sm";

export default function RatingCategoriesModal({ categories = [], token, onClose, onChanged }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [items, setItems] = useState(categories);
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    const trimmed = label.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      const res = await fetch("/api/fellow-performance-rating-categories", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ label: trimmed }),
      });
      const json = await res.json();
      if (json.success) {
        setItems((prev) => (prev.some((c) => c.id === json.data.id) ? prev : [...prev, json.data]));
        setLabel("");
        toast.success("Rating category added!");
        if (onChanged) onChanged();
      } else {
        toast.error(json.error || "Failed to add rating category");
      }
    } catch (err) {
      console.error("Add rating category error:", err);
      toast.error("An error occurred while adding the category");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (category) => {
    const confirmed = await confirm({
      title: "Delete Rating Category",
      message: `Delete the "${category.label}" rating category? Existing scores are kept.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/fellow-performance-rating-categories/${category.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (json.success) {
        setItems((prev) => prev.filter((c) => c.id !== category.id));
        toast.success("Rating category deleted!");
        if (onChanged) onChanged();
      } else {
        toast.error(json.error || "Failed to delete rating category");
      }
    } catch (err) {
      console.error("Delete rating category error:", err);
      toast.error("An error occurred while deleting the category");
    }
  };

  return (
    <Modal
      title="Manage Ratings"
      subtitle="Add or remove the rating categories shown for every fellow performance."
      onClose={onClose}
      size="sm"
      footer={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-on-surface-variant uppercase tracking-wide mb-2">
              Add Rating Category
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAdd();
                }
              }}
              placeholder="e.g. Classroom Management"
              className={inputClass}
            />
          </div>
          <ModalActionButton
            type="button"
            onClick={handleAdd}
            disabled={saving || !label.trim()}
            className="px-4 py-2 rounded-full bg-primary text-white font-semibold hover:bg-primary-container transition-colors cursor-pointer text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 justify-center"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            {saving ? "Adding..." : "Add"}
          </ModalActionButton>
        </div>
      }
    >
        <div className="space-y-5">
          <div className="space-y-2">
            {items.length === 0 ? (
              <p className="text-sm text-on-surface-variant">
                No rating categories yet. Add one below.
              </p>
            ) : (
              items.map((category) => (
                <div
                  key={category.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg border border-outline-variant/20 bg-surface-container-lowest"
                >
                  <span className="text-sm font-semibold text-on-surface">{category.label}</span>
                  <button
                    type="button"
                    onClick={() => handleDelete(category)}
                    className="text-on-surface-variant hover:text-red-600 transition-colors cursor-pointer"
                    title="Delete category"
                  >
                    <span className="material-symbols-outlined text-[18px]">delete</span>
                  </button>
                </div>
              ))
            )}
          </div>

          <p className="text-xs text-on-surface-variant">
            Removing a category hides it from new and existing records, but previously submitted
            scores are retained.
          </p>
        </div>
    </Modal>
  );
}

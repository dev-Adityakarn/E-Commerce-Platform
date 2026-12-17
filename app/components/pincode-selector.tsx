"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, MapPin, X } from "lucide-react";
import { useViewer } from "./cart-provider";
import { isValidIndianPincode, sanitizePincodeInput } from "../lib/pincode";
import { Button } from "./ui/button";

export function PincodeSelector() {
  const { pincode, setPincode } = useViewer();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onDocDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDocDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDocDown);
    };
  }, [open]);

  function openDialog() {
    setDraft(pincode);
    setError("");
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => inputRef.current?.focus(), 30);
      }
      return next;
    });
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const clean = draft.trim();
    if (!isValidIndianPincode(clean)) {
      setError("Enter a valid 6-digit Indian pincode (starting with 1–9).");
      return;
    }
    setPincode(clean);
    setError("");
    setOpen(false);
  }

  function handleClear() {
    setPincode("");
    setDraft("");
    setError("");
    setOpen(false);
  }

  return (
    <div ref={wrapRef} className="fs-pincode-wrap">
      <button
        type="button"
        className="fs-pincode-btn"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? dialogId : undefined}
        onClick={openDialog}
      >
        <MapPin size={16} strokeWidth={1.5} className="fs-pincode-pin" aria-hidden="true" />
        <span className="fs-pincode-text">
          <span className="fs-pincode-kicker">Deliver to</span>
          <span className="fs-pincode-val">{pincode || "Set pincode"}</span>
        </span>
        <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>

      {open ? (
        <div
          id={dialogId}
          className="fs-pincode-panel"
          role="dialog"
          aria-label="Choose delivery pincode"
        >
          <form onSubmit={handleSave}>
            <div className="fs-pincode-panel-head">
              <strong>Choose delivery pincode</strong>
              <button
                type="button"
                className="fs-pincode-close"
                aria-label="Close pincode dialog"
                onClick={() => setOpen(false)}
              >
                <X size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
            <p className="fs-pincode-help">
              Enter a 6-digit Indian PIN code to save your delivery area on this device.
            </p>
            <div className="fs-pincode-form-row">
              <input
                ref={inputRef}
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={draft}
                onChange={(e) => {
                  setDraft(sanitizePincodeInput(e.target.value));
                  if (error) setError("");
                }}
                placeholder="e.g. 560001"
                aria-label="6-digit Indian pincode"
                className="fs-pincode-input"
              />
              <Button type="submit" size={40} variant="primary">
                Apply
              </Button>
            </div>
            {error ? (
              <p className="fs-pincode-error" role="alert">
                {error}
              </p>
            ) : null}
            {pincode ? (
              <Button
                type="button"
                variant="text"
                size={32}
                className="fs-pincode-clear"
                onClick={handleClear}
              >
                Clear saved pincode
              </Button>
            ) : null}
          </form>
        </div>
      ) : null}
    </div>
  );
}

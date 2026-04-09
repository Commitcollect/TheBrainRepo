"use client";
import { useEffect } from "react";
import { createPortal } from "react-dom";

export default function LevelModal({ subject, onSelect, onClose }) {
  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  const levels = [
    { level: "SL", name: "Standard Level", desc: "Core syllabus content with foundational depth", color: "#1B4FD8" },
    { level: "HL", name: "Higher Level", desc: "Extended syllabus with additional HL-only topics", color: "#7C3AED" },
  ];

  const modal = (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100vh",
        background: "rgba(0,0,0,0.6)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: "1.5rem",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "white",
          borderRadius: "20px",
          padding: "2rem",
          maxWidth: "440px",
          width: "100%",
          position: "relative",
          boxShadow: "0 25px 60px rgba(0,0,0,0.3)",
        }}
      >
        <button
          onClick={onClose}
          style={{
            position: "absolute",
            top: "1rem",
            right: "1rem",
            background: "#f3f2ef",
            border: "1px solid #e8e5e0",
            borderRadius: "999px",
            width: "28px",
            height: "28px",
            cursor: "pointer",
            fontSize: "0.7rem",
            color: "#6b6459",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          x
        </button>

        <div style={{ fontSize: "2rem", marginBottom: "0.75rem" }}>
          {subject.icon}
        </div>

        <h2 style={{
          fontFamily: "Georgia, serif",
          fontSize: "1.4rem",
          fontWeight: 700,
          margin: "0 0 0.3rem",
          letterSpacing: "-0.02em",
          color: "#18160f",
        }}>
          {subject.fullTitle}
        </h2>

        <p style={{
          fontSize: "0.9rem",
          color: "#6b6459",
          margin: "0 0 1.5rem",
        }}>
          Which level are you studying?
        </p>

        <div style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "0.75rem",
          marginBottom: "1.25rem",
        }}>
          {levels.map(({ level, name, desc, color }) => (
            <button
              key={level}
              onClick={() => onSelect(level)}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: "0.2rem",
                padding: "1.1rem 1rem",
                borderRadius: "14px",
                border: "2px solid #e8e5e0",
                background: "#fafaf8",
                cursor: "pointer",
                textAlign: "left",
                fontFamily: "inherit",
              }}
            >
              <span style={{ fontSize: "1.5rem", fontWeight: 800, color, lineHeight: 1 }}>
                {level}
              </span>
              <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "#18160f", marginTop: "0.3rem" }}>
                {name}
              </span>
              <span style={{ fontSize: "0.74rem", color: "#6b6459", lineHeight: 1.4 }}>
                {desc}
              </span>
            </button>
          ))}
        </div>

        <p style={{
          fontSize: "0.75rem",
          color: "#a09990",
          textAlign: "center",
          margin: 0,
          lineHeight: 1.5,
        }}>
          You can still work with any tutor regardless of level.
        </p>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}

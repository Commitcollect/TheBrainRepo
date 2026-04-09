"use client";
import { useState, useEffect } from "react";

export default function SearchFilter({ tutors, onFilter }) {
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("rating");

  useEffect(() => {
    let filtered = [...tutors];

    if (query.trim()) {
      const q = query.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.bio.toLowerCase().includes(q) ||
          t.subjects.some((s) => s.toLowerCase().includes(q)) ||
          t.speciality.toLowerCase().includes(q)
      );
    }

    if (sortBy === "rating") {
      filtered.sort((a, b) => b.rating - a.rating);
    } else if (sortBy === "price-low") {
      filtered.sort((a, b) => a.hourlyRate - b.hourlyRate);
    } else if (sortBy === "price-high") {
      filtered.sort((a, b) => b.hourlyRate - a.hourlyRate);
    } else if (sortBy === "reviews") {
      filtered.sort((a, b) => b.reviews - a.reviews);
    }

    onFilter(filtered);
  }, [query, sortBy, tutors]);

  return (
    <div className="search-filter">
      <div className="search-wrap">
        <span className="search-icon">🔍</span>
        <input
          type="text"
          placeholder="Search by name, subject, or specialty..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="search-input"
        />
        {query && (
          <button className="clear-btn" onClick={() => setQuery("")}>✕</button>
        )}
      </div>

      <select
        value={sortBy}
        onChange={(e) => setSortBy(e.target.value)}
        className="sort-select"
      >
        <option value="rating">Sort: Top Rated</option>
        <option value="reviews">Sort: Most Reviewed</option>
        <option value="price-low">Sort: Price ↑</option>
        <option value="price-high">Sort: Price ↓</option>
      </select>

      <style jsx>{`
        .search-filter {
          display: flex;
          gap: 0.75rem;
          align-items: center;
          flex-wrap: wrap;
          margin-bottom: 2rem;
        }
        .search-wrap {
          flex: 1;
          min-width: 200px;
          position: relative;
          display: flex;
          align-items: center;
        }
        .search-icon {
          position: absolute;
          left: 0.9rem;
          font-size: 0.9rem;
          pointer-events: none;
        }
        .search-input {
          width: 100%;
          padding: 0.7rem 2.5rem 0.7rem 2.4rem;
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 10px;
          font-size: 0.9rem;
          color: var(--text-primary);
          outline: none;
          transition: border-color 0.15s, box-shadow 0.15s;
          font-family: inherit;
        }
        .search-input::placeholder { color: var(--muted); }
        .search-input:focus {
          border-color: var(--accent);
          box-shadow: 0 0 0 3px var(--accent-glow);
        }
        .clear-btn {
          position: absolute;
          right: 0.75rem;
          background: none;
          border: none;
          cursor: pointer;
          color: var(--muted);
          font-size: 0.75rem;
          padding: 0.25rem;
        }
        .sort-select {
          padding: 0.7rem 1rem;
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 10px;
          font-size: 0.85rem;
          color: var(--text-primary);
          outline: none;
          cursor: pointer;
          font-family: inherit;
          font-weight: 600;
          white-space: nowrap;
        }
        .sort-select:focus {
          border-color: var(--accent);
        }
      `}</style>
    </div>
  );
}

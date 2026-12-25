import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';

interface TagInputProps {
  values: string[];
  onChange: (next: string[]) => void;
  suggestions: string[];
  placeholder: string;
  variant: 'mood' | 'genre' | 'instrument';
}

export const TagInput: React.FC<TagInputProps> = ({
  values,
  onChange,
  suggestions,
  placeholder,
  variant,
}) => {
  const [draft, setDraft] = useState('');

  const addTag = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const exists = values.some((v) => v.toLowerCase() === clean.toLowerCase());
    if (!exists) {
      onChange([...values, clean]);
    }
    setDraft('');
  };

  const removeTag = (tag: string) => {
    onChange(values.filter((v) => v !== tag));
  };

  const availableSuggestions = suggestions
    .filter((s) => !values.some((v) => v.toLowerCase() === s.toLowerCase()))
    .filter((s) => !draft.trim() || s.toLowerCase().includes(draft.trim().toLowerCase()))
    .slice(0, 10);

  return (
    <div>
      <div className="tag-input-box">
        {values.length > 0 && (
          <div className="tag-input-selected">
            {values.map((tag) => (
              <span key={tag} className={`tag-removable tag-${variant}`}>
                {tag}
                <button
                  type="button"
                  aria-label={`Remove ${tag}`}
                  onClick={() => removeTag(tag)}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="tag-input-row">
          <input
            type="text"
            value={draft}
            placeholder={placeholder}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                addTag(draft);
              } else if (e.key === 'Backspace' && !draft && values.length > 0) {
                removeTag(values[values.length - 1]);
              }
            }}
          />
          {draft.trim() && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => addTag(draft)}
              style={{ padding: '0.2rem 0.5rem' }}
            >
              <Plus size={12} /> Add
            </button>
          )}
        </div>
      </div>

      {availableSuggestions.length > 0 && (
        <div className="tag-suggestions">
          {availableSuggestions.map((s) => (
            <button
              key={s}
              type="button"
              className="suggestion-pill"
              onClick={() => addTag(s)}
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

import { useId, useState, type KeyboardEvent } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { Button } from './Button';
import './TagSelector.css';

interface TagSelectorProps {
  label: string;
  hint?: string;
  options: readonly string[];
  selected: string[];
  onChange: (next: string[]) => void;
  addPlaceholder?: string;
}

export function TagSelector({
  label,
  hint,
  options,
  selected,
  onChange,
  addPlaceholder = 'Add custom option...'
}: TagSelectorProps) {
  const [customValue, setCustomValue] = useState('');
  const inputId = useId();

  const selectedLower = new Set(selected.map((item) => item.toLowerCase()));
  const customTags = selected.filter(
    (item) => !options.some((opt) => opt.toLowerCase() === item.toLowerCase())
  );

  const toggleTag = (tag: string) => {
    const exists = selectedLower.has(tag.toLowerCase());
    if (exists) {
      onChange(selected.filter((item) => item.toLowerCase() !== tag.toLowerCase()));
    } else {
      onChange([...selected, tag]);
    }
  };

  const addCustomTag = () => {
    const trimmed = customValue.trim();
    if (!trimmed) return;
    if (!selectedLower.has(trimmed.toLowerCase())) {
      onChange([...selected, trimmed]);
    }
    setCustomValue('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addCustomTag();
    }
  };

  return (
    <fieldset className="sc-tags-field">
      <legend className="sc-tags-field__legend">{label}</legend>
      {hint ? <span className="sc-tags-field__hint">{hint}</span> : null}

      <div className="sc-tags-field__chips">
        {options.map((option) => {
          const isSelected = selectedLower.has(option.toLowerCase());
          return (
            <button
              key={option}
              type="button"
              className={`sc-chip ${isSelected ? 'sc-chip--selected' : ''}`.trim()}
              aria-pressed={isSelected}
              onClick={() => toggleTag(option)}
            >
              {isSelected ? <Check size={13} aria-hidden="true" /> : null}
              <span>{option}</span>
            </button>
          );
        })}

        {customTags.map((tag) => (
          <button
            key={tag}
            type="button"
            className="sc-chip sc-chip--selected"
            aria-pressed="true"
            onClick={() => toggleTag(tag)}
          >
            <span>{tag}</span>
            <X size={13} aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className="sc-tags-field__custom">
        <label htmlFor={inputId} className="sr-only">
          {addPlaceholder}
        </label>
        <input
          id={inputId}
          type="text"
          className="sc-tags-field__custom-input"
          value={customValue}
          onChange={(e) => setCustomValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={addPlaceholder}
          maxLength={48}
        />
        <Button type="button" variant="secondary" size="sm" onClick={addCustomTag}>
          <Plus size={14} aria-hidden="true" />
          Add
        </Button>
      </div>
    </fieldset>
  );
}

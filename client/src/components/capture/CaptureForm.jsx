import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "./CaptureForm.css";
import { createKnowledge, updateKnowledge } from "../../services/knowledgeService";

const categories = ["Frontend", "Backend", "Database", "System Design", "DSA", "Behavioral", "Other"];
const CUSTOM_CATEGORY_OPTION = "__custom_category__";

function CaptureForm() {
  const location = useLocation();
  const navigate = useNavigate();

  const editMode = location.state?.editMode || false;
  const knowledge = location.state?.knowledge;

  const [formData, setFormData] = useState(() => {
    if (editMode && knowledge) {
      return {
        title: knowledge.title,
        category: knowledge.category ?? "",
        difficulty: knowledge.difficulty,
        notes: knowledge.notes,
        tags: (knowledge.tags || []).join(", "),
      };
    }
    return { title: "", category: "Frontend", difficulty: "Beginner", notes: "", tags: "" };
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const usesCustomCategory = !categories.includes(formData.category);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleCategorySelection = (e) => {
    const selectedCategory = e.target.value;
    setFormData((prev) => ({
      ...prev,
      category: selectedCategory === CUSTOM_CATEGORY_OPTION
        ? (categories.includes(prev.category) ? "" : prev.category)
        : selectedCategory,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    const tags = formData.tags.split(",").map((tag) => tag.trim()).filter(Boolean);
    const category = formData.category.trim();
    if (!category) {
      setFormError("Enter a category before saving.");
      return;
    }
    if (category.length > 100) {
      setFormError("Category must be 100 characters or fewer.");
      return;
    }
    if (tags.length > 20) {
      setFormError("Add no more than 20 tags.");
      return;
    }
    if (tags.some((tag) => tag.length > 40)) {
      setFormError("Each tag must be 40 characters or fewer.");
      return;
    }
    const normalizedTags = [...new Map(tags.map((tag) => [tag.toLocaleLowerCase(), tag])).values()];

    setIsSubmitting(true);
    try {
      const payload = {
        ...formData,
        title: formData.title.trim(),
        category,
        notes: formData.notes.trim(),
        tags: normalizedTags,
      };

      if (editMode) {
        await updateKnowledge(knowledge._id, payload);
      } else {
        await createKnowledge(payload);
      }

      navigate("/vault", { replace: true, state: { vaultState: location.state?.vaultState } });
    } catch (error) {
      setFormError(error.response?.data?.message || (editMode
        ? "Failed to update this knowledge card. Please try again."
        : "Failed to save this knowledge card. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="capture-container">
      <div className="capture-header">
        <h1>
          {editMode ? "Edit Knowledge" : "Capture Knowledge"}
        </h1>

        <p>
          Turn what you learn into structured knowledge for future revision and
          interviews.
        </p>
      </div>

      <form className="capture-form" onSubmit={handleSubmit}>
        {formError && <p className="capture-error" role="alert">{formError}</p>}
        <div className="form-group">
          <label htmlFor="knowledge-title">Title</label>

          <input
            type="text"
            name="title"
            id="knowledge-title"
            value={formData.title}
            onChange={handleChange}
            placeholder="e.g. React useMemo"
            required
            minLength={1}
            maxLength={120}
          />
        </div>

        <div className="form-group">
          <label htmlFor="knowledge-category">Category</label>

          <select
            name="category"
            id="knowledge-category"
            value={usesCustomCategory ? CUSTOM_CATEGORY_OPTION : formData.category}
            onChange={handleCategorySelection}
            required
          >
            {categories.map((category) => <option key={category}>{category}</option>)}
            <option value={CUSTOM_CATEGORY_OPTION}>Custom category</option>
          </select>
        </div>

        {usesCustomCategory && (
          <div className="form-group">
            <label htmlFor="knowledge-custom-category">Custom category name</label>
            <input
              type="text"
              name="category"
              id="knowledge-custom-category"
              value={formData.category}
              onChange={handleChange}
              placeholder="e.g. Cloud Architecture"
              required
              maxLength={100}
              aria-describedby="knowledge-custom-category-hint"
            />
            <small id="knowledge-custom-category-hint">Enter between 1 and 100 characters.</small>
          </div>
        )}

        <div className="form-group">
          <label>Difficulty</label>

          <div className="difficulty-group">
            <label>
              <input
                type="radio"
                name="difficulty"
                value="Beginner"
                checked={formData.difficulty === "Beginner"}
                onChange={handleChange}
              />
              Beginner
            </label>

            <label>
              <input
                type="radio"
                name="difficulty"
                value="Intermediate"
                checked={formData.difficulty === "Intermediate"}
                onChange={handleChange}
              />
              Intermediate
            </label>

            <label>
              <input
                type="radio"
                name="difficulty"
                value="Advanced"
                checked={formData.difficulty === "Advanced"}
                onChange={handleChange}
              />
              Advanced
            </label>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="knowledge-notes">Notes</label>

          <textarea
            rows="8"
            name="notes"
            id="knowledge-notes"
            value={formData.notes}
            onChange={handleChange}
            placeholder="Write what you've learned..."
            required
            maxLength={20000}
          />
        </div>

        <div className="form-group">
          <label htmlFor="knowledge-tags">Tags</label>

          <input
            type="text"
            name="tags"
            id="knowledge-tags"
            value={formData.tags}
            onChange={handleChange}
            placeholder="React, Hooks, Performance"
            aria-describedby="knowledge-tags-hint"
          />
          <small id="knowledge-tags-hint">Optional. Up to 20 tags, 40 characters each.</small>
        </div>

        <button type="submit" className="save-btn" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : editMode ? "Update Knowledge" : "Save Knowledge"}
        </button>
      </form>
    </section>
  );
}

export default CaptureForm;

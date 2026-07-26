import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "./CaptureForm.css";
import api from "../../services/api";

function CaptureForm() {
  const location = useLocation();
  const navigate = useNavigate();

  const editMode = location.state?.editMode || false;
  const knowledge = location.state?.knowledge;

  const [formData, setFormData] = useState({
    title: "",
    category: "Frontend",
    difficulty: "Beginner",
    notes: "",
    tags: "",
  });

  useEffect(() => {
    if (editMode && knowledge) {
      setFormData({
        title: knowledge.title,
        category: knowledge.category,
        difficulty: knowledge.difficulty,
        notes: knowledge.notes,
        tags: knowledge.tags.join(", "),
      });
    }
  }, [editMode, knowledge]);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const payload = {
        ...formData,
        tags: formData.tags
          .split(",")
          .map((tag) => tag.trim())
          .filter((tag) => tag !== ""),
      };

      if (editMode) {
        await api.put(`/knowledge/${knowledge._id}`, payload);

        alert("✅ Knowledge updated successfully!");
      } else {
        await api.post("/knowledge", payload);

        alert("✅ Knowledge saved successfully!");
      }

      setFormData({
        title: "",
        category: "Frontend",
        difficulty: "Beginner",
        notes: "",
        tags: "",
      });

      navigate("/vault");
    } catch (error) {
      console.error(error);

      alert(
        editMode
          ? "❌ Failed to update knowledge."
          : "❌ Failed to save knowledge."
      );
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
        <div className="form-group">
          <label>Title</label>

          <input
            type="text"
            name="title"
            value={formData.title}
            onChange={handleChange}
            placeholder="e.g. React useMemo"
          />
        </div>

        <div className="form-group">
          <label>Category</label>

          <select
            name="category"
            value={formData.category}
            onChange={handleChange}
          >
            <option>Frontend</option>
            <option>Backend</option>
            <option>Database</option>
            <option>System Design</option>
            <option>DSA</option>
            <option>Behavioral</option>
            <option>Other</option>
          </select>
        </div>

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
          <label>Notes</label>

          <textarea
            rows="8"
            name="notes"
            value={formData.notes}
            onChange={handleChange}
            placeholder="Write what you've learned..."
          />
        </div>

        <div className="form-group">
          <label>Tags</label>

          <input
            type="text"
            name="tags"
            value={formData.tags}
            onChange={handleChange}
            placeholder="React, Hooks, Performance"
          />
        </div>

        <button type="submit" className="save-btn">
          {editMode ? "Update Knowledge" : "Save Knowledge"}
        </button>
      </form>
    </section>
  );
}

export default CaptureForm;
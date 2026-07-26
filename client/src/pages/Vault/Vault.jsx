import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import KnowledgeCard from "../../components/vault/KnowledgeCard";
import "./Vault.css";

const Vault = () => {
  const [knowledge, setKnowledge] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchKnowledge = async () => {
      try {
        const response = await api.get("/knowledge");
        setKnowledge(response.data.data);
      } catch (error) {
        console.error("Error fetching knowledge:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchKnowledge();
  }, []);

  const handleEdit = (knowledge) => {
  navigate("/capture", {
    state: {
      editMode: true,
      knowledge,
    },
  });
};
 
  const deleteKnowledge = async (id) => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this knowledge?",
    );

    if (!confirmDelete) return;

    try {
      await api.delete(`/knowledge/${id}`);

      setKnowledge((prev) => prev.filter((item) => item._id !== id));
    } catch (error) {
      console.error(error);
      alert("Failed to delete knowledge.");
    }
  };

  if (loading) {
    return (
      <div className="vault-page">
        <h2>Loading knowledge...</h2>
      </div>
    );
  }

  return (
    <div className="vault-page">
      <h1>Knowledge Vault</h1>

      <p>
        {knowledge.length} Knowledge Card{knowledge.length !== 1 ? "s" : ""}
      </p>

      <div className="vault-grid">
        {knowledge.length > 0 ? (
          knowledge.map((item) => (
            <KnowledgeCard
              key={item._id}
              knowledge={item}
              onDelete={deleteKnowledge}
              onEdit={handleEdit}
            />
          ))
        ) : (
          <h3>No knowledge found.</h3>
        )}
      </div>
    </div>
  );
};

export default Vault;

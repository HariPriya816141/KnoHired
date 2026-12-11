import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { deleteKnowledge, queryKnowledge, setKnowledgeFavorite } from "../../services/knowledgeService";
import KnowledgeCard from "../../components/vault/KnowledgeCard";
import "./Vault.css";

const PAGE_SIZE = 20;
const CATEGORIES = ["Frontend", "Backend", "Database", "System Design", "DSA", "Behavioral", "Other"];

function initialVaultState(state) {
  const saved = state?.vaultState || {};
  return {
    search: typeof saved.search === "string" ? saved.search : "",
    category: typeof saved.category === "string" ? saved.category : "",
    difficulty: typeof saved.difficulty === "string" ? saved.difficulty : "",
    favoriteOnly: Boolean(saved.favoriteOnly),
    sort: ["newest", "oldest", "alphabetical"].includes(saved.sort) ? saved.sort : "newest",
    page: Number.isInteger(saved.page) && saved.page > 0 ? saved.page : 1,
  };
}

const Vault = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [knowledge, setKnowledge] = useState([]);
  const [filters, setFilters] = useState(() => initialVaultState(location.state));
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [pendingFavoriteIds, setPendingFavoriteIds] = useState(() => new Set());
  const [deletingId, setDeletingId] = useState("");

  useEffect(() => {
    let active = true;
    const params = {
      q: filters.search.trim() || undefined,
      category: filters.category.trim() || undefined,
      difficulty: filters.difficulty || undefined,
      favorite: filters.favoriteOnly ? "true" : undefined,
      sort: filters.sort,
      page: filters.page,
      limit: PAGE_SIZE,
    };
    const timer = setTimeout(() => {
      queryKnowledge(params)
        .then(({ data }) => {
          if (!active) return;
          setKnowledge(data.data);
          setTotalCount(data.totalCount);
          setTotalPages(data.totalPages);
          if (data.page !== filters.page) setFilters((current) => ({ ...current, page: data.page }));
          setError("");
        })
        .catch(() => {
          if (active) setError("We couldn't load your Knowledge Vault. Check your connection and try again.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, filters.search ? 250 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [filters, reloadKey]);

  const setFilter = (updates) => {
    setLoading(true);
    setError("");
    setFilters((current) => ({ ...current, ...updates, page: 1 }));
  };

  const handleEdit = (item) => {
    navigate("/capture", {
      state: {
        editMode: true,
        knowledge: item,
        vaultState: filters,
      },
    });
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this knowledge?")) return;
    setDeletingId(id);
    setActionError("");
    try {
      await deleteKnowledge(id);
      setLoading(true);
      setReloadKey((current) => current + 1);
    } catch {
      setActionError("We couldn't delete this card. Please try again.");
    } finally {
      setDeletingId("");
    }
  };

  const handleFavorite = async (item) => {
    const nextValue = !item.isFavorite;
    setPendingFavoriteIds((current) => new Set(current).add(item._id));
    setActionError("");
    try {
      const { data } = await setKnowledgeFavorite(item._id, nextValue);
      if (filters.favoriteOnly && !nextValue) {
        setLoading(true);
        setReloadKey((current) => current + 1);
      } else {
        setKnowledge((current) => current.map((entry) => entry._id === item._id ? data.data : entry));
      }
    } catch {
      setActionError("We couldn't update this favorite. Your card was left unchanged; please try again.");
    } finally {
      setPendingFavoriteIds((current) => {
        const next = new Set(current);
        next.delete(item._id);
        return next;
      });
    }
  };

  const clearFilters = () => {
    setLoading(true);
    setFilters({ search: "", category: "", difficulty: "", favoriteOnly: false, sort: "newest", page: 1 });
  };

  const hasFilters = Boolean(filters.search.trim() || filters.category || filters.difficulty || filters.favoriteOnly);

  return (
    <div className="vault-page">
      <div className="vault-heading">
        <div>
          <h1>Knowledge Vault</h1>
          <p>{totalCount} Knowledge Card{totalCount !== 1 ? "s" : ""}</p>
        </div>
      </div>

      <section className="vault-controls" aria-label="Search and filter knowledge">
        <label className="vault-search-field">
          <span>Search</span>
          <input
            type="search"
            value={filters.search}
            onChange={(event) => setFilter({ search: event.target.value })}
            placeholder="Search titles and notes"
            maxLength={100}
          />
        </label>
        <label>
          <span>Category</span>
          <input
            type="text"
            list="vault-category-options"
            value={filters.category}
            onChange={(event) => setFilter({ category: event.target.value })}
            placeholder="All categories"
            maxLength={100}
          />
          <datalist id="vault-category-options">
            {CATEGORIES.map((category) => <option key={category} value={category} />)}
          </datalist>
        </label>
        <label>
          <span>Difficulty</span>
          <select value={filters.difficulty} onChange={(event) => setFilter({ difficulty: event.target.value })}>
            <option value="">All difficulties</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
        </label>
        <label>
          <span>Sort by</span>
          <select value={filters.sort} onChange={(event) => setFilter({ sort: event.target.value })}>
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="alphabetical">Alphabetical</option>
          </select>
        </label>
        <label className="vault-favorite-filter">
          <input
            type="checkbox"
            checked={filters.favoriteOnly}
            onChange={(event) => setFilter({ favoriteOnly: event.target.checked })}
          />
          Favorites only
        </label>
        {hasFilters && <button className="vault-clear-btn" type="button" onClick={clearFilters}>Clear filters</button>}
      </section>

      {actionError && <p className="vault-error" role="alert">{actionError}</p>}

      {loading ? (
        <div className="vault-state" role="status">Loading your knowledge...</div>
      ) : error ? (
        <div className="vault-state vault-error-state" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => { setLoading(true); setReloadKey((current) => current + 1); }}>Try again</button>
        </div>
      ) : knowledge.length === 0 ? (
        <div className="vault-state">
          <h2>{hasFilters ? "No matching knowledge" : "Your Vault is ready"}</h2>
          <p>{hasFilters ? "Try changing your search or filters." : "Capture a learning note and it will appear here."}</p>
          {hasFilters && <button type="button" onClick={clearFilters}>Clear filters</button>}
        </div>
      ) : (
        <>
          <div className="vault-grid">
            {knowledge.map((item) => (
              <KnowledgeCard
                key={item._id}
                knowledge={item}
                onDelete={handleDelete}
                onEdit={handleEdit}
                onFavorite={handleFavorite}
                favoritePending={pendingFavoriteIds.has(item._id)}
                deletePending={deletingId === item._id}
              />
            ))}
          </div>
          {totalPages > 1 && (
            <nav className="vault-pagination" aria-label="Knowledge pages">
              <button
                type="button"
                onClick={() => { setLoading(true); setFilters((current) => ({ ...current, page: current.page - 1 })); }}
                disabled={loading || filters.page <= 1}
              >Previous</button>
              <span>Page {filters.page} of {totalPages}</span>
              <button
                type="button"
                onClick={() => { setLoading(true); setFilters((current) => ({ ...current, page: current.page + 1 })); }}
                disabled={loading || filters.page >= totalPages}
              >Next</button>
            </nav>
          )}
        </>
      )}
    </div>
  );
};

export default Vault;

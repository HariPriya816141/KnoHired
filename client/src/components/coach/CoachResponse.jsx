import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./CoachResponse.css";

function CoachResponse({ response }) {
  if (!response) return null;

  return (
    <div className="coach-response">
      <h2>{response.title}</h2>

      <div className="coach-response-content">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>
          {response.content}
        </ReactMarkdown>
      </div>
    </div>
  );
}

export default CoachResponse;
import ReactMarkdown from 'react-markdown';

interface Props {
  content: string;
}

export default function DocViewer({ content }: Props) {
  return (
    <div className="doc-viewer">
      <div className="doc-content">
        <ReactMarkdown>{content}</ReactMarkdown>
      </div>
    </div>
  );
}

import './Brand.css';

// The app name, shown in the header and above the login / signup forms.
// It is plain text with no router link so it also works on pages shown before login.
export default function Brand({ className = '' }) {
  return <span className={`brand ${className}`.trim()}>Go-N-Study</span>;
}

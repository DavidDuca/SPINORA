import { Link } from 'react-router-dom';
export default function NotFound() {
  return (<div className="mx-auto max-w-md px-4 py-24 text-center"><h1 className="text-3xl font-bold">Page not found</h1>
    <p className="mt-2 text-muted">That address doesn't exist or has moved.</p><Link to="/" className="btn-primary mt-6">Back to home</Link></div>);
}

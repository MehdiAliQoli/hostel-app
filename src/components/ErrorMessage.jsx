// Shows a red error box. Shows nothing when there is no message.
export default function ErrorMessage({ message }) {
  if (!message) return null;
  return <div className="notice error">{message}</div>;
}

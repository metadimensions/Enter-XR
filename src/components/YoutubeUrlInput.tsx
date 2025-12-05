import React from 'react';

interface YoutubeUrlInputProps {
  value: string;
  onChange: (value: string) => void;
}

function YoutubeUrlInput({ value, onChange }: YoutubeUrlInputProps) {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
  };

  return (
    <div style={styles.container}>
      <input
        type="text"
        value={value}
        onChange={handleChange}
        placeholder="Enter YouTube URL..."
        style={styles.input}
      />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    marginBottom: '2rem',
  },
  input: {
    width: '100%',
    padding: '1rem',
    fontSize: '1rem',
    border: '2px solid rgba(255, 255, 255, 0.3)',
    borderRadius: '8px',
    background: 'rgba(255, 255, 255, 0.1)',
    color: 'white',
    outline: 'none',
    boxSizing: 'border-box',
  },
};

export default YoutubeUrlInput;


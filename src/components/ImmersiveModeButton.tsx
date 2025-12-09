import React from 'react';

interface ImmersiveModeButtonProps {
  onClick: () => void;
  disabled?: boolean;
}

function ImmersiveModeButton({ onClick, disabled }: ImmersiveModeButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        ...styles.button,
        ...(disabled ? styles.buttonDisabled : {}),
      }}
    >
      Immersive Mode
    </button>
  );
}



const styles: Record<string, React.CSSProperties> = {
  button: {
    padding: '1rem 3rem',
    fontSize: '1.2rem',
    fontWeight: 'bold',
    color: 'white',
    background: 'rgba(255, 255, 255, 0.2)',
    border: '2px solid white',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'all 0.3s ease',
  },
  buttonDisabled: {
    opacity: 0.5,
    cursor: 'not-allowed',
  },
};

export default ImmersiveModeButton;


import React from 'react';

interface ImmersiveModeButtonProps {
  onClick: () => void;
  disabled?: boolean;
}

//function which will be immserivceModeButton on click disabled and the immersiveMode Button props
//disabled is a boolean that is passed to the button 
//onClick is a function that is paused to the button 
//the function click is a function is passed to the button to the disabled to the immsersiveMode button props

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


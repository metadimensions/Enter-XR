import React, { useState } from 'react';
import YoutubeUrlInput from './components/YoutubeUrlInput';
import ImmersiveModeButton from './components/ImmersiveModeButton';
import PortalScene from './components/PortalScene';

function App() {
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [isImmersive, setIsImmersive] = useState(false);

  const handleEnterImmersive = () => {
    if (youtubeUrl.trim()) {
      setIsImmersive(true);
    }
  };

  // const handleEnterPortal = () => { 
  //   if (youtubeUrl.trim()) {
  //     setIsPortal(true);
  //   }
  // };

  const handleExitImmersive = () => {
    setIsImmersive(false);
  };

  if (isImmersive) {
    return (
      <PortalScene
        youtubeUrl={youtubeUrl}
        onExit={handleExitImmersive}
      />
    );
  }

  return (
    <div style={styles.container}>
      <div style={styles.content}>
        <h1 style={styles.title}>Enter</h1>
        <p style={styles.subtitle}>WebXR Immersive Experience</p>
        
        <YoutubeUrlInput
          value={youtubeUrl}
          onChange={setYoutubeUrl}
        />
        
        <ImmersiveModeButton
          onClick={handleEnterImmersive}
          disabled={!youtubeUrl.trim()}
        />
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
  },
  content: {
    textAlign: 'center',
    padding: '2rem',
    maxWidth: '500px',
  },
  title: {
    fontSize: '3rem',
    fontWeight: 'bold',
    color: 'white',
    margin: '0 0 0.5rem 0',
  },
  subtitle: {
    fontSize: '1.2rem',
    color: 'rgba(255, 255, 255, 0.9)',
    margin: '0 0 2rem 0',
  },
};

export default App;


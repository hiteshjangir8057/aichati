import React, { useRef, useEffect } from 'react';

interface AudioVisualizerProps {
  stream: MediaStream;
}

const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ stream }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // FIX: Explicitly type the ref to allow for an undefined initial value.
  const animationFrameRef = useRef<number | undefined>();

  useEffect(() => {
    if (!stream || !canvasRef.current) return;

    // FIX: The AudioContext constructor is called without arguments for broader browser compatibility.
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const analyser = audioContext.createAnalyser();
    const source = audioContext.createMediaStreamSource(stream);
    source.connect(analyser);

    analyser.fftSize = 256;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    const canvas = canvasRef.current;
    const canvasCtx = canvas.getContext('2d');
    
    let isCancelled = false;

    const draw = () => {
      if (isCancelled || !canvasCtx) return;
      animationFrameRef.current = requestAnimationFrame(draw);

      analyser.getByteFrequencyData(dataArray);

      canvasCtx.clearRect(0, 0, canvas.width, canvas.height);
      
      const barWidth = (canvas.width / bufferLength) * 2.5;
      let barHeight;
      let x = 0;
      
      const themeColor = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
      const [h, s, l] = themeColor.split(' ').map(parseFloat);
      
      for (let i = 0; i < bufferLength; i++) {
        barHeight = dataArray[i] / 2;
        
        canvasCtx.fillStyle = `hsl(${h} ${s}% ${l}%)`;
        canvasCtx.fillRect(x, canvas.height - barHeight / 2, barWidth, barHeight);
        
        x += barWidth + 1;
      }
    };

    draw();

    return () => {
      isCancelled = true;
      if(animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      source.disconnect();
      analyser.disconnect();
      audioContext.close();
    };
  }, [stream]);

  return <canvas ref={canvasRef} width="300" height="40" className="absolute top-0" />;
};

export default AudioVisualizer;

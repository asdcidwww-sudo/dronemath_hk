import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, RotateCcw, CheckCircle, Scissors } from 'lucide-react';
import { playSound } from '../utils/sound';

interface LaboratoryProps {
  sides: number;
  onComplete: () => void;
  onClose: () => void;
}

export const Laboratory: React.FC<LaboratoryProps> = ({ sides, onComplete, onClose }) => {
  const [step, setStep] = useState(0); // 0: Start, 1..n: Added diagonals
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // N-gon points calculation
  const radius = 120;
  const centerX = 200;
  const centerY = 200;
  const points: {x: number, y: number}[] = [];
  
  for (let i = 0; i < sides; i++) {
    const angle = (Math.PI * 2 * i) / sides - Math.PI / 2;
    points.push({
      x: centerX + radius * Math.cos(angle),
      y: centerY + radius * Math.sin(angle),
    });
  }

  // Max diagonals from vertex 0 is sides - 3.
  // Actually we want to divide into (n-2) triangles.
  // We need (sides - 3) diagonals to make (sides - 2) triangles.
  const maxDiagonals = sides - 3;
  
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    
    // Clear
    ctx.clearRect(0, 0, 400, 400);
    
    // Draw Polygon
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.closePath();
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(59, 130, 246, 0.1)';
    ctx.fill();

    // Draw Diagonals based on step
    // Step represents how many diagonals drawn.
    // Diagonals connect Vertex 0 to Vertex 2, 3, ...
    ctx.strokeStyle = '#f59e0b';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    
    for (let i = 0; i < step; i++) {
       // Target vertex index starts at 2
       const targetIndex = 2 + i;
       if (targetIndex < points.length - 1) {
         ctx.beginPath();
         ctx.moveTo(points[0].x, points[0].y);
         ctx.lineTo(points[targetIndex].x, points[targetIndex].y);
         ctx.stroke();
       }
    }
    ctx.setLineDash([]);

    // Draw Numbers for Triangles if complete
    if (step >= maxDiagonals) {
      ctx.fillStyle = '#f59e0b';
      ctx.font = 'bold 20px Fredoka';
      ctx.textAlign = 'center';
      
      // Heuristic to place numbers roughly in center of triangles
      // Triangle i is formed by Vertex 0, Vertex i+1, Vertex i+2
      for(let i=0; i < sides - 2; i++) {
         const v1 = points[0];
         const v2 = points[i+1];
         const v3 = points[i+2];
         const cx = (v1.x + v2.x + v3.x) / 3;
         const cy = (v1.y + v2.y + v3.y) / 3;
         ctx.fillText(`${i+1}`, cx, cy);
      }
    }
    
    // Draw Vertices
    ctx.fillStyle = '#1e293b';
    points.forEach((p, idx) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.fill();
      // Highlight Vertex 0
      if (idx === 0) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });

  }, [step, sides]);

  const handleCut = () => {
    if (step <= maxDiagonals) {
      playSound('click');
      setStep(s => s + 1);
    }
  };

  const isComplete = step > maxDiagonals || (sides === 3 && step === 0);

  useEffect(() => {
    if (isComplete) {
       onComplete();
    }
  }, [isComplete]);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-float">
        <div className="bg-amber-400 p-4 flex justify-between items-center">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Scissors className="w-6 h-6" /> 幾何實驗室
          </h2>
          <button onClick={onClose} className="text-white hover:bg-amber-500 rounded-full p-1">
            <RotateCcw className="w-6 h-6" />
          </button>
        </div>
        
        <div className="p-6 flex flex-col md:flex-row gap-6">
          <div className="flex-1 flex justify-center bg-slate-50 rounded-xl border border-slate-200">
             <canvas ref={canvasRef} width={400} height={400} className="w-full h-auto max-w-[400px]" />
          </div>
          
          <div className="flex-1 space-y-4">
            <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
              <h3 className="font-bold text-blue-800 mb-2">任務：切割多邊形</h3>
              <p className="text-sm text-blue-600 mb-2">
                從頂點出發，看看能切出幾個三角形？
              </p>
              <div className="text-sm font-mono bg-white p-2 rounded border border-blue-100">
                邊數 n = {sides}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {!isComplete && (
                 <button 
                   onClick={handleCut}
                   className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold shadow-lg transform transition active:scale-95 flex items-center justify-center gap-2"
                 >
                   <Scissors className="w-5 h-5" /> 
                   {sides === 3 ? "三角形不用切" : "切一刀 (畫對角線)"}
                 </button>
              )}
              
              {isComplete && (
                <div className="animate-pulse bg-green-100 p-4 rounded-xl border border-green-200 text-green-800">
                  <div className="flex items-center gap-2 font-bold text-lg mb-2">
                    <CheckCircle className="w-6 h-6" /> 發現規律！
                  </div>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    <li>切出了 <strong>{sides - 2}</strong> 個三角形</li>
                    <li>每個三角形內角和是 <strong>180°</strong></li>
                    <li>多邊形內角和 = <strong>({sides} - 2) × 180°</strong></li>
                  </ul>
                  <button onClick={onClose} className="mt-4 w-full py-2 bg-green-500 text-white rounded-lg font-bold">
                    我明白了 (獲得規律卡)
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
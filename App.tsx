import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Play, RotateCcw, Award, Star, Map as MapIcon, 
  HelpCircle, Lightbulb, User, Download, Lock, Check,
  ChevronRight, ArrowUp, Hand
} from 'lucide-react';
import { Laboratory } from './components/Laboratory';
import { LEVELS, LevelData, PlayerProgress, DroneProgram, GameView, BADGES } from './types';
import { playSound } from './utils/sound';

// --- Components Helpers ---

const StarRating: React.FC<{ stars: number }> = ({ stars }) => (
  <div className="flex gap-1">
    {[1, 2, 3].map((i) => (
      <Star 
        key={i} 
        className={`w-4 h-4 ${i <= stars ? 'fill-yellow-400 text-yellow-400' : 'text-slate-300'}`} 
      />
    ))}
  </div>
);

// --- Main App ---

export default function App() {
  // State
  const [view, setView] = useState<GameView>('INTRO');
  const [currentLevelId, setCurrentLevelId] = useState<number>(1);
  const [progress, setProgress] = useState<PlayerProgress>({
    unlockedLevels: [1],
    stars: {},
    bestError: {},
    badges: []
  });
  
  // Game Logic State
  const [program, setProgram] = useState<DroneProgram>({ sides: 3, length: 100, angle: 60 });
  const [isRunning, setIsRunning] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [canvasFeedback, setCanvasFeedback] = useState<{status: 'idle'|'success'|'fail', message: string}>({status: 'idle', message: ''});
  const [failCount, setFailCount] = useState(0);
  const [showLab, setShowLab] = useState(false);
  const [hasLabCard, setHasLabCard] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  
  // Tutorial State: 0=Off, 1=Welcome, 2=InputAngle, 3=ClickRun
  const [tutorialStep, setTutorialStep] = useState(0);

  // Refs for Canvas
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const droneRef = useRef<{x: number, y: number, heading: number, step: number, segmentProgress: number}>({
    x: 0, y: 0, heading: 0, step: 0, segmentProgress: 0
  });
  const animationFrameRef = useRef<number>();

  // Derived
  const currentLevel = LEVELS.find(l => l.id === currentLevelId) || LEVELS[0];
  const isCreative = currentLevel.sides === 0;

  // --- Audio ---
  const playSfx = (type: Parameters<typeof playSound>[0]) => playSound(type);

  // --- Handlers ---

  const unlockBadge = (badgeId: string) => {
    if (!progress.badges.includes(badgeId)) {
      playSfx('badge');
      setProgress(p => ({ ...p, badges: [...p.badges, badgeId] }));
      // Optional: Show toast
    }
  };

  const startTutorial = () => {
    handleLevelSelect(1);
    // Reset to default specifically for tutorial
    setProgram({ sides: 3, length: 100, angle: 0 });
    setTutorialStep(1);
  };

  const handleLevelSelect = (id: number) => {
    if (!progress.unlockedLevels.includes(id)) return;
    setCurrentLevelId(id);
    const level = LEVELS.find(l => l.id === id);
    
    // Reset state for new level
    setProgram({
      sides: level?.sides || 3,
      length: 100,
      angle: 0 // Reset angle for user to input
    });
    setFailCount(0);
    setHintsUsed(0);
    setCanvasFeedback({ status: 'idle', message: '' });
    setIsFinished(false);
    setView('LEVEL');
    playSfx('click');
  };

  const runSimulation = () => {
    if (program.angle <= 0 || program.sides < 3) {
      setCanvasFeedback({ status: 'fail', message: '參數好像不太對哦？' });
      playSfx('fail');
      return;
    }

    // End tutorial if running
    if (tutorialStep > 0) {
      setTutorialStep(0);
    }

    // Badge Check: Looper
    if (program.sides > 0) unlockBadge('looper');

    setIsRunning(true);
    setIsFinished(false);
    setCanvasFeedback({ status: 'idle', message: '' });
    
    // Init Drone State
    droneRef.current = {
      x: 0, y: 0, heading: 0, step: 0, segmentProgress: 0
    };

    playSfx('drone');
  };

  // --- Animation Loop ---
  useEffect(() => {
    if (!isRunning) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Simulation params
    const startX = canvas.width / 2 - (program.length * 0.5); // Rough centering
    const startY = canvas.height / 2 + (program.length * 0.5);
    const speed = 1.5; // Reduced speed

    const render = () => {
      // Clear
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Draw Grid (Subtle on sky background)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for(let i=0; i<canvas.width; i+=40) { ctx.moveTo(i,0); ctx.lineTo(i,canvas.height); }
      for(let i=0; i<canvas.height; i+=40) { ctx.moveTo(0,i); ctx.lineTo(canvas.width,i); }
      ctx.stroke();

      // Draw Base/Home
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(startX, startY, 8, 0, Math.PI*2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px Fredoka';
      ctx.fillText("H", startX-4, startY+4);

      // --- Calculate Logic ---
      const totalSteps = program.sides;
      // Actual turn logic: The drone turns by the EXTERIOR angle.
      // Exterior = 180 - Interior.
      // User inputs Interior Angle.
      const turnAngleRad = (180 - program.angle) * (Math.PI / 180);
      
      let currX = startX;
      let currY = startY;
      let currHeading = 0; // 0 is East

      // 1. Draw completed segments
      ctx.strokeStyle = '#2563eb'; // Stronger blue
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = "rgba(0,0,0,0.3)";
      ctx.shadowBlur = 4;
      ctx.beginPath();
      ctx.moveTo(startX, startY);

      for(let i=0; i < droneRef.current.step; i++) {
        currX += Math.cos(currHeading) * program.length;
        currY += Math.sin(currHeading) * program.length; 
        ctx.lineTo(currX, currY);
        currHeading -= turnAngleRad; 
      }
      ctx.stroke();
      ctx.shadowBlur = 0; // Reset shadow

      // 2. Animate current segment
      if (droneRef.current.step < totalSteps) {
        droneRef.current.segmentProgress += speed;
        
        const segmentRatio = Math.min(droneRef.current.segmentProgress / program.length, 1.0);
        const nextX = currX + Math.cos(currHeading) * (program.length * segmentRatio);
        const nextY = currY + Math.sin(currHeading) * (program.length * segmentRatio);

        ctx.beginPath();
        ctx.moveTo(currX, currY);
        ctx.lineTo(nextX, nextY);
        ctx.strokeStyle = '#f59e0b'; // Amber for active
        ctx.lineWidth = 5;
        ctx.stroke();

        // Drone Icon
        ctx.save();
        ctx.translate(nextX, nextY);
        ctx.rotate(currHeading); 
        // Simple drone shape
        ctx.fillStyle = '#4f46e5';
        ctx.fillRect(-12, -12, 24, 24);
        // Rotors (Animated)
        const rotorOffset = (Date.now() / 50) % Math.PI; // Spin effect
        ctx.fillStyle = '#1e293b';
        [[-12,-12], [12,-12], [12,12], [-12,12]].forEach(([rx, ry]) => {
           ctx.beginPath(); 
           ctx.arc(rx, ry, 6, 0, Math.PI*2); 
           ctx.fill();
           // Rotor blades blur
           ctx.strokeStyle = 'rgba(255,255,255,0.5)';
           ctx.beginPath(); ctx.moveTo(rx-8, ry); ctx.lineTo(rx+8, ry); ctx.stroke();
           ctx.beginPath(); ctx.moveTo(rx, ry-8); ctx.lineTo(rx, ry+8); ctx.stroke();
        });
        ctx.restore();

        if (droneRef.current.segmentProgress >= program.length) {
          droneRef.current.step++;
          droneRef.current.segmentProgress = 0;
          playSfx('drone');
        }
      } else {
        // Animation Complete
        setIsRunning(false);
        setIsFinished(true);

        // Check Error
        const dist = Math.sqrt(Math.pow(currX - startX, 2) + Math.pow(currY - startY, 2));
        const passed = dist < 5; // Tolerance 5px

        if (passed) {
          playSfx('success');
          handleSuccess(dist);
        } else {
          playSfx('fail');
          handleFail();
        }
      }

      if (isRunning) {
        animationFrameRef.current = requestAnimationFrame(render);
      }
    };

    animationFrameRef.current = requestAnimationFrame(render);

    return () => {
       if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isRunning, program]);

  // --- Logic Handlers ---

  const handleSuccess = (errorVal: number) => {
    const attempts = failCount + 1;
    let starsEarned = 1;
    if (attempts <= currentLevel.par) starsEarned = 3;
    else if (attempts <= currentLevel.par + 2) starsEarned = 2;

    setCanvasFeedback({
      status: 'success',
      message: `任務完成！誤差 ${Math.round(errorVal)}px`
    });

    if (failCount > 0) unlockBadge('engineer');

    // Update Progress
    setProgress(prev => {
      const newStars = { ...prev.stars, [currentLevelId]: Math.max(prev.stars[currentLevelId] || 0, starsEarned) };
      const newUnlocked = prev.unlockedLevels.includes(currentLevelId + 1) 
        ? prev.unlockedLevels 
        : [...prev.unlockedLevels, currentLevelId + 1];
      
      return {
        ...prev,
        stars: newStars,
        unlockedLevels: newUnlocked,
        bestError: { ...prev.bestError, [currentLevelId]: Math.min(prev.bestError[currentLevelId] || 9999, errorVal) }
      };
    });
  };

  const handleFail = () => {
    setFailCount(prev => prev + 1);
    
    // Check for "Sum vs Angle" Confusion
    const correctSum = (program.sides - 2) * 180;

    let msg = "閉合失敗！";
    if (Math.abs(program.angle - correctSum) < 5) {
      msg = "警報！你輸入的是內角總和，但我每次轉彎只需要轉一個角哦！";
    } else {
      const failT = failCount + 1;
      if (failT === 1) msg = "飛行軌跡沒閉合。檢查一下旋轉角度？";
      else if (failT === 2) msg = "提示：用幾何實驗室數數三角形吧！";
      else if (failT >= 3) msg = "提示：內角和 = (邊數-2) × 180，算出一個角是多少？";
    }

    setCanvasFeedback({ status: 'fail', message: msg });
  };

  // --- Views ---

  const renderIntro = () => (
    <div className="h-screen flex flex-col items-center justify-center bg-theme-intro text-white p-6 relative overflow-hidden">
      <div className="z-10 max-w-2xl text-center animate-float">
        <div className="bg-sky-500 w-24 h-24 rounded-3xl mx-auto mb-6 flex items-center justify-center shadow-lg shadow-sky-500/50 ring-4 ring-sky-500/30">
          <Play className="w-12 h-12 text-white fill-current" />
        </div>
        <h1 className="text-5xl font-bold mb-4 font-['Fredoka'] drop-shadow-md">無人機飛進數學課堂</h1>
        <h2 className="text-2xl text-sky-200 mb-8 font-light">多邊形內角和飛行訓練</h2>
        
        <div className="bg-slate-900/80 backdrop-blur-md p-6 rounded-2xl border border-slate-700 mb-8 text-left shadow-2xl">
          <p className="text-lg mb-2 font-bold text-sky-400">小飛手教練：</p>
          <p className="text-slate-300 leading-relaxed">
            “歡迎歸隊，學員！我們要給無人機編寫飛行程式，讓它在空中畫出完美的多邊形防禦網。
            這不僅考驗駕駛技術，更考驗你的<span className="text-amber-400 font-bold">數學推理</span>能力。準備好了嗎？”
          </p>
        </div>

        <button 
          onClick={() => { playSfx('click'); startTutorial(); }}
          className="bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white text-xl font-bold py-4 px-12 rounded-full shadow-2xl transition transform hover:scale-105 ring-2 ring-white/20"
        >
          開始特訓 (新手教學)
        </button>
      </div>
    </div>
  );

  const renderMap = () => (
    <div className="min-h-screen bg-theme-map p-8">
      <div className="max-w-5xl mx-auto">
        <header className="flex justify-between items-center mb-12 bg-slate-900/80 backdrop-blur-md p-6 rounded-2xl border border-slate-700 shadow-xl">
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <MapIcon className="w-8 h-8 text-sky-400" /> 任務地圖
          </h1>
          <div className="flex gap-4">
             <div className="bg-slate-800 px-4 py-2 rounded-xl shadow-inner border border-slate-700 flex items-center gap-2 text-white">
                <Award className="text-amber-400" />
                <span className="font-bold">{progress.badges.length} 徽章</span>
             </div>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {LEVELS.map((level) => {
            const unlocked = progress.unlockedLevels.includes(level.id);
            const stars = progress.stars[level.id] || 0;
            
            return (
              <button
                key={level.id}
                disabled={!unlocked}
                onClick={() => handleLevelSelect(level.id)}
                className={`relative p-6 rounded-2xl border text-left transition-all duration-300 group shadow-lg backdrop-blur-sm
                  ${unlocked 
                    ? 'bg-white/95 border-slate-200 hover:border-sky-400 hover:shadow-sky-500/20 hover:-translate-y-1' 
                    : 'bg-slate-800/60 border-slate-700 opacity-80 cursor-not-allowed'
                  }`}
              >
                {!unlocked && <Lock className="absolute top-6 right-6 text-slate-500 w-6 h-6" />}
                {unlocked && stars > 0 && (
                   <div className="absolute top-6 right-6 flex gap-1">
                      <StarRating stars={stars} />
                   </div>
                )}
                
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 shadow-sm ${unlocked ? 'bg-sky-100 text-sky-600' : 'bg-slate-700 text-slate-500'}`}>
                  <span className="font-bold text-xl">{level.id}</span>
                </div>
                
                <h3 className={`text-xl font-bold mb-2 ${unlocked ? 'text-slate-800' : 'text-slate-400'}`}>{level.name}</h3>
                <p className={`text-sm mb-4 ${unlocked ? 'text-slate-500' : 'text-slate-500'}`}>{level.description}</p>
                <div className={`text-xs font-mono p-1 rounded inline-block ${unlocked ? 'bg-slate-100 text-slate-500' : 'bg-slate-800 text-slate-600'}`}>
                  目標: {level.targetShape}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderLevel = () => {
    // Hint Logic
    const showHintBtn = failCount > 0;
    
    return (
      <div className="h-screen flex flex-col md:flex-row bg-slate-100 overflow-hidden relative">
        {/* Tutorial Overlay Step 1: Welcome Modal */}
        {tutorialStep === 1 && (
          <div className="absolute inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
             <div className="bg-white rounded-3xl p-8 max-w-md w-full animate-float shadow-2xl text-center">
                <div className="w-16 h-16 bg-sky-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <User className="w-8 h-8 text-sky-600" />
                </div>
                <h3 className="text-2xl font-bold text-slate-800 mb-2">長官好！</h3>
                <p className="text-slate-600 mb-6 leading-relaxed">
                  歡迎來到基礎訓練場。我們需要讓無人機飛行一個完美的<span className="font-bold text-sky-600">正三角形</span>路徑。
                </p>
                <button 
                  onClick={() => { playSfx('click'); setTutorialStep(2); }}
                  className="bg-sky-500 hover:bg-sky-600 text-white font-bold py-3 px-8 rounded-xl shadow-lg w-full"
                >
                  開始編程
                </button>
             </div>
          </div>
        )}

        {/* Left Sidebar */}
        <div className="w-full md:w-1/3 lg:w-1/4 bg-white border-r border-slate-200 flex flex-col z-20 shadow-xl">
          <div className="p-6 bg-slate-900 text-white">
            <button onClick={() => setView('MAP')} className="text-slate-400 hover:text-white flex items-center gap-2 mb-4 text-sm font-bold uppercase tracking-wider transition">
              <RotateCcw className="w-4 h-4" /> 返回地圖
            </button>
            <h2 className="text-2xl font-bold text-amber-400 mb-1">{currentLevel.name}</h2>
            <p className="text-slate-400 text-sm">目標: {currentLevel.targetShape}</p>
          </div>

          <div className="flex-1 p-6 overflow-y-auto">
            {/* Story/Coach */}
            <div className="flex gap-4 mb-6">
              <div className="w-12 h-12 bg-sky-100 rounded-full flex-shrink-0 flex items-center justify-center border-2 border-sky-200 shadow-sm">
                <User className="text-sky-600" />
              </div>
              <div className="bg-sky-50 p-4 rounded-2xl rounded-tl-none border border-sky-100 text-sm text-sky-900 relative shadow-sm">
                <p>
                  {failCount === 0 
                    ? `長官，我們需要一個閉合的${currentLevel.targetShape}路徑。請計算正確的內角並輸入指令。` 
                    : "遇到亂流了嗎？別灰心，檢查一下數學參數！"}
                </p>
                {/* Dynamic Hint Bubble */}
                {canvasFeedback.message && (
                  <div className={`mt-3 p-2 rounded bg-white border border-red-100 text-red-600 font-bold text-xs flex gap-2 items-start animate-pulse shadow-sm`}>
                    <Lightbulb className="w-4 h-4 flex-shrink-0" />
                    {canvasFeedback.message}
                  </div>
                )}
              </div>
            </div>

            {/* Hint Cards */}
            {showHintBtn && (
              <div className="space-y-3 mb-6">
                <p className="text-xs font-bold text-slate-400 uppercase">戰術支援道具</p>
                <button 
                  onClick={() => { setShowLab(true); unlockBadge('splitter'); setHintsUsed(h => h+1); }}
                  className="w-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 p-3 rounded-xl flex items-center gap-3 border border-indigo-200 transition shadow-sm"
                >
                  <div className="bg-white p-1 rounded-lg"><RotateCcw className="w-4 h-4" /></div>
                  <div className="text-left">
                    <span className="block font-bold text-sm">去實驗室切切看</span>
                    <span className="block text-xs opacity-70">找內角和規律</span>
                  </div>
                </button>
                {hasLabCard && (
                  <div className="bg-green-50 p-3 rounded-xl border border-green-200 text-green-800 text-sm font-bold flex items-center gap-2 shadow-sm">
                    <Check className="w-4 h-4" /> 已獲得規律卡: (n-2)×180°
                  </div>
                )}
              </div>
            )}
            
            {/* Victory Action */}
            {canvasFeedback.status === 'success' && (
              <div className="mt-4 animate-float">
                <div className="bg-amber-100 border border-amber-300 p-4 rounded-xl text-center mb-4 shadow-sm">
                  <h3 className="text-amber-700 font-bold text-lg mb-2">任務成功！</h3>
                  <div className="flex justify-center mb-2">
                    <StarRating stars={3} /> {/* Simplified for demo */}
                  </div>
                </div>
                <button 
                   onClick={() => setView('CERTIFICATE')}
                   className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl shadow-lg flex justify-center items-center gap-2 transition active:scale-95"
                >
                  <Award className="w-5 h-5" /> 領取飛行證書
                </button>
                {currentLevelId < LEVELS.length && (
                  <button 
                    onClick={() => handleLevelSelect(currentLevelId + 1)}
                    className="w-full mt-3 py-3 bg-sky-500 hover:bg-sky-600 text-white font-bold rounded-xl shadow-lg flex justify-center items-center gap-2 transition active:scale-95"
                  >
                    下一關 <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Workspace */}
        <div className="flex-1 flex flex-col h-full relative">
          
          {/* Canvas Area with SKY Background */}
          <div className="flex-1 bg-theme-sky relative flex items-center justify-center overflow-hidden">
             
             <canvas 
               ref={canvasRef} 
               width={600} 
               height={500}
               className="bg-white/40 backdrop-blur-sm rounded-xl shadow-2xl border border-white/50 max-w-full max-h-full m-4"
             />

             {/* Coordinates / Status Overlay */}
             <div className="absolute top-6 right-6 bg-white/90 backdrop-blur px-3 py-1 rounded-full text-xs font-mono text-slate-500 border border-slate-200 shadow-sm">
                X: {Math.round(droneRef.current.x)} Y: {Math.round(droneRef.current.y)}
             </div>
          </div>

          {/* Coding Area (Bottom Panel) */}
          <div className="h-auto min-h-[220px] bg-white border-t border-slate-200 p-6 z-10 shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.1)]">
            <div className="max-w-4xl mx-auto flex flex-col md:flex-row gap-8 items-start relative">
              
              {/* The "Code Block" Visual */}
              <div className="flex-1 w-full font-mono text-sm">
                 <h3 className="text-xs font-bold text-slate-400 uppercase mb-3">飛行控制程式</h3>
                 <div className="bg-slate-100 p-4 rounded-xl border border-slate-200 space-y-2">
                    {/* Block: Start */}
                    <div className="flex items-center gap-2 text-emerald-600 font-bold">
                       <div className="w-8 h-8 bg-emerald-100 rounded flex items-center justify-center shadow-sm">🚀</div>
                       <span className="bg-white px-2 py-1 rounded shadow-sm border border-emerald-100">起飛 (Start)</span>
                    </div>
                    
                    {/* Block: Loop */}
                    <div className="pl-4 border-l-2 border-slate-300 ml-4 space-y-2">
                       <div className="flex items-center gap-2">
                          <span className="text-slate-500">重複執行</span>
                          <input 
                            type="number" 
                            value={program.sides || ''} 
                            readOnly={!isCreative}
                            onChange={(e) => setProgram({...program, sides: parseInt(e.target.value) || 0})}
                            className={`w-16 p-1 rounded border text-center font-bold shadow-sm ${isCreative ? 'bg-white border-sky-300 focus:ring-2 focus:ring-sky-200' : 'bg-slate-200 text-slate-500'}`}
                          />
                          <span className="text-slate-500">次:</span>
                       </div>

                       {/* Block: Forward */}
                       <div className="flex items-center gap-2 pl-4">
                          <ArrowUp className="w-4 h-4 text-sky-500" />
                          <span className="bg-white px-2 py-1 rounded border border-slate-200 shadow-sm">前進</span>
                          <span className="font-bold text-sky-600">{program.length}</span>
                          <span className="text-slate-400 text-xs">米</span>
                       </div>

                       {/* Block: Turn */}
                       <div className="flex items-center gap-2 pl-4 relative">
                          <RotateCcw className="w-4 h-4 text-amber-500" />
                          <span className="bg-white px-2 py-1 rounded border border-slate-200 shadow-sm">左轉 (內角)</span>
                          <div className="relative">
                            <input 
                              type="number" 
                              placeholder="?"
                              value={program.angle === 0 ? '' : program.angle}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setProgram({...program, angle: val});
                                // Tutorial Step 2 Logic
                                if (tutorialStep === 2 && val === 60) {
                                  playSfx('click');
                                  setTutorialStep(3);
                                }
                              }}
                              className={`w-20 p-1 rounded border border-amber-300 bg-amber-50 text-center font-bold text-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-400 shadow-sm transition-all duration-300 ${tutorialStep === 2 ? 'ring-4 ring-amber-400 scale-110 z-50' : ''}`}
                            />
                            {/* Tutorial Tooltip: Step 2 */}
                            {tutorialStep === 2 && (
                               <div className="absolute left-1/2 -top-16 -translate-x-1/2 bg-amber-600 text-white text-xs px-3 py-2 rounded-lg whitespace-nowrap animate-bounce shadow-xl z-50">
                                 正三角形內角是 60° <br/> 請輸入 60
                                 <div className="absolute left-1/2 bottom-[-6px] -translate-x-1/2 border-l-8 border-r-8 border-t-8 border-l-transparent border-r-transparent border-t-amber-600"></div>
                               </div>
                            )}
                          </div>
                          <span className="text-slate-400 text-xs">度</span>
                       </div>
                    </div>

                    {/* Block: End */}
                    <div className="flex items-center gap-2 text-emerald-600 font-bold opacity-50">
                       <div className="w-8 h-8 border-2 border-emerald-100 rounded flex items-center justify-center">🏁</div>
                       <span>降落 (Land)</span>
                    </div>
                 </div>
              </div>

              {/* Action Buttons */}
              <div className="w-full md:w-auto flex flex-col gap-3 relative">
                 <div className="relative">
                    <button 
                      onClick={runSimulation}
                      disabled={isRunning}
                      className={`
                        w-full md:w-48 py-4 rounded-xl font-bold text-lg shadow-xl flex items-center justify-center gap-2 transition-all transform active:scale-95
                        ${isRunning 
                            ? 'bg-slate-100 text-slate-400 cursor-wait' 
                            : 'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white hover:-translate-y-0.5'
                        }
                        ${tutorialStep === 3 ? 'ring-4 ring-green-400 scale-105 z-50 animate-pulse' : ''}
                      `}
                    >
                      {isRunning ? '飛行中...' : '執行程式'} <Play className="w-5 h-5 fill-current" />
                    </button>
                    {/* Tutorial Tooltip: Step 3 */}
                    {tutorialStep === 3 && (
                       <div className="absolute left-1/2 -top-14 -translate-x-1/2 bg-green-600 text-white text-xs px-3 py-2 rounded-lg whitespace-nowrap animate-bounce shadow-xl z-50 font-bold">
                         太棒了！點擊起飛！
                         <div className="absolute left-1/2 bottom-[-6px] -translate-x-1/2 border-l-8 border-r-8 border-t-8 border-l-transparent border-r-transparent border-t-green-600"></div>
                       </div>
                    )}
                 </div>
                 
                 <button 
                   onClick={() => {
                     setProgram({...program, angle: 0});
                     setCanvasFeedback({status: 'idle', message: ''});
                     const ctx = canvasRef.current?.getContext('2d');
                     if(ctx) ctx.clearRect(0,0, 600, 500);
                   }}
                   className="w-full py-2 text-slate-500 hover:bg-slate-50 rounded-lg font-bold text-sm border border-transparent hover:border-slate-200 transition"
                 >
                   重置數據
                 </button>
              </div>

            </div>
          </div>
        </div>

        {/* Laboratory Modal */}
        {showLab && (
          <Laboratory 
            sides={program.sides > 0 ? program.sides : 3} 
            onClose={() => setShowLab(false)}
            onComplete={() => setHasLabCard(true)}
          />
        )}
      </div>
    );
  };

  const renderCertificate = () => {
    // Generate certificate Image Logic would go here in a real app using another canvas
    // For this mock, we render a nice DOM card
    return (
      <div className="min-h-screen bg-theme-intro flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-8 max-w-lg w-full animate-float shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-amber-400 via-sky-500 to-emerald-500"></div>
          
          <div className="text-center mb-8">
            <Award className="w-16 h-16 text-amber-500 mx-auto mb-4" />
            <h2 className="text-3xl font-bold text-slate-800">飛行資格認證</h2>
            <p className="text-slate-500 mt-2">DroneMath: Polygon Pilot</p>
          </div>

          <div className="bg-slate-50 rounded-xl p-6 border border-slate-200 mb-6 space-y-4 shadow-inner">
            <div className="flex justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">關卡</span>
              <span className="font-bold text-slate-800">{currentLevel.name}</span>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">多邊形</span>
              <span className="font-bold text-slate-800">{program.sides} 邊形</span>
            </div>
            <div className="flex justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">內角參數</span>
              <span className="font-bold text-sky-600">{program.angle}°</span>
            </div>
            <div className="flex justify-between items-center pt-2">
              <span className="text-slate-500">評級</span>
              <StarRating stars={3} />
            </div>
          </div>

          <div className="bg-amber-50 p-4 rounded-xl border border-amber-100 text-amber-900 text-sm italic mb-8 shadow-sm">
             "掌握了內角和公式 {(program.sides - 2)} × 180°，就能征服所有多邊形航線！"
          </div>

          <div className="flex gap-4">
            <button 
              onClick={() => setView('MAP')}
              className="flex-1 py-3 border-2 border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 transition"
            >
              繼續挑戰
            </button>
            <button 
               onClick={() => alert("證書圖片已生成並下載（模擬）")}
               className="flex-1 py-3 bg-sky-500 text-white rounded-xl font-bold shadow-lg hover:bg-sky-600 flex items-center justify-center gap-2 transition transform active:scale-95"
            >
              <Download className="w-5 h-5" /> 保存證書
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="font-sans">
      {view === 'INTRO' && renderIntro()}
      {view === 'MAP' && renderMap()}
      {view === 'LEVEL' && renderLevel()}
      {view === 'CERTIFICATE' && renderCertificate()}
    </div>
  );
}
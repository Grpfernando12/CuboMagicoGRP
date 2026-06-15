import { 
  Loader2, Upload, Grip, RefreshCcw, ArrowRight,
  ArrowUp, ArrowDown, ArrowLeft, RotateCw, RotateCcw,
  Zap, Check
} from "lucide-react";
import React, { useState, useRef } from "react";
import cubejs from "cubejs";

const VALID_COLORS = ["branco", "amarelo", "verde", "azul", "vermelho", "laranja"];
const COLOR_MAPPING: Record<string, string> = {
  branco: "#ffffff",
  amarelo: "#facc15",
  verde: "#22c55e",
  azul: "#3b82f6",
  vermelho: "#ef4444",
  laranja: "#f97316",
  incerto: "#9ca3af",
};

type FaceArray = string[];

interface CubeState {
  U: FaceArray;
  R: FaceArray;
  F: FaceArray;
  D: FaceArray;
  L: FaceArray;
  B: FaceArray;
}

const DEFAULT_CUBE: CubeState = {
  U: Array(9).fill("incerto"),
  R: Array(9).fill("incerto"),
  F: Array(9).fill("incerto"),
  D: Array(9).fill("incerto"),
  L: Array(9).fill("incerto"),
  B: Array(9).fill("incerto"),
};

interface StepState {
  move: string;
  cubeString: string;
}

export default function App() {
  const [screen, setScreen] = useState<"HOME" | "ANALYZING" | "EDITOR" | "SOLVER">("HOME");
  const [cubeState, setCubeState] = useState<CubeState>(DEFAULT_CUBE);
  const [errorMsg, setErrorMsg] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [solutionSteps, setSolutionSteps] = useState<StepState[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState(-1);
  const [faceColorMapping, setFaceColorMapping] = useState<Record<string, string>>({});

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        setScreen("ANALYZING");
        setErrorMsg("");
        const response = await fetch("/api/analyze-cube", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64: reader.result }),
        });

        if (!response.ok) {
          throw new Error("Falha ao analisar a imagem");
        }

        const data = await response.json();
        const resCube = data.result || {};
        const newCube: CubeState = { ...DEFAULT_CUBE };
        (["U", "R", "F", "D", "L", "B"] as const).forEach((face) => {
          if (Array.isArray(resCube[face])) {
            newCube[face] = resCube[face].map((c: string) =>
              VALID_COLORS.includes(c?.toLowerCase()) ? c.toLowerCase() : "incerto"
            );
          }
        });
        setCubeState(newCube);
        setScreen("EDITOR");
      } catch (err: any) {
        setErrorMsg(err.message || "Erro desconhecido");
        setScreen("HOME");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleManualEntry = () => {
    setCubeState(DEFAULT_CUBE);
    setScreen("EDITOR");
  };

  const cycleColor = (face: keyof CubeState, index: number) => {
    setCubeState((prev) => {
      const faceColors = [...prev[face]];
      const currentColor = faceColors[index];
      let nextColorIndex = 0;
      if (currentColor !== "incerto") {
        nextColorIndex = (VALID_COLORS.indexOf(currentColor) + 1) % VALID_COLORS.length;
      }
      faceColors[index] = VALID_COLORS[nextColorIndex];
      return { ...prev, [face]: faceColors };
    });
  };

  const validateAndSolve = () => {
    setErrorMsg("");

    const colorCounts: Record<string, number> = {};
    const centerColors: Record<string, string> = {
      U: cubeState.U[4],
      R: cubeState.R[4],
      F: cubeState.F[4],
      D: cubeState.D[4],
      L: cubeState.L[4],
      B: cubeState.B[4],
    };

    let hasUncertain = false;

    (["U", "R", "F", "D", "L", "B"] as const).forEach((face) => {
      cubeState[face].forEach((c) => {
        if (c === "incerto") hasUncertain = true;
        colorCounts[c] = (colorCounts[c] || 0) + 1;
      });
    });

    if (hasUncertain) {
      setErrorMsg("Ainda há quadrados com cores incertas.");
      return;
    }

    let countError = "";
    VALID_COLORS.forEach((vc) => {
      if (colorCounts[vc] !== 9) {
        countError += ` Há ${colorCounts[vc] || 0} ${vc}s (esperado 9).`;
      }
    });

    if (countError) {
      setErrorMsg("Erro nas cores:" + countError);
      return;
    }

    const uniqueCenters = new Set(Object.values(centerColors));
    if (uniqueCenters.size < 6) {
      setErrorMsg("Todos os 6 centros devem ter cores diferentes!");
      return;
    }

    const colorToFace: Record<string, string> = {};
    const localFaceToColor: Record<string, string> = {};
    Object.entries(centerColors).forEach(([face, color]) => {
      colorToFace[color] = face;
      localFaceToColor[face] = color;
    });

    let puzzleString = "";
    (["U", "R", "F", "D", "L", "B"] as const).forEach((face) => {
      cubeState[face].forEach((color) => {
        puzzleString += colorToFace[color];
      });
    });

    try {
      cubejs.initSolver();
      const solverCube = cubejs.fromString(puzzleString);
      if (solverCube.isSolved()) {
         setSolutionSteps([]);
         setScreen("SOLVER");
         setCurrentStepIndex(-1);
         return;
      }
      
      const solution = solverCube.solve();
      const steps = solution.split(" ").filter(Boolean);
      
      const stepStates: StepState[] = [];
      const simCube = cubejs.fromString(puzzleString);
      
      steps.forEach(step => {
         simCube.move(step);
         stepStates.push({
            move: step,
            cubeString: simCube.asString()
         });
      });
      
      setFaceColorMapping(localFaceToColor);
      setSolutionSteps(stepStates);
      setCurrentStepIndex(0);
      setScreen("SOLVER");
    } catch (err: any) {
      setErrorMsg("Cubo inválido: Não é possível resolver com essas cores. Verifique todas as posições.");
    }
  };

  const getSimpleInstruction = (move: string) => {
    switch (move) {
      case "U": return "Camada de CIMA vai para a ESQUERDA";
      case "U'": return "Camada de CIMA vai para a DIREITA";
      case "U2": return "Camada de CIMA dá MEIA-VOLTA (180°)";
      
      case "D": return "Camada de BAIXO vai para a DIREITA";
      case "D'": return "Camada de BAIXO vai para a ESQUERDA";
      case "D2": return "Camada de BAIXO dá MEIA-VOLTA (180°)";
      
      case "R": return "Lado DIREITO vai para CIMA";
      case "R'": return "Lado DIREITO vai para BAIXO";
      case "R2": return "Lado DIREITO dá MEIA-VOLTA (180°)";
      
      case "L": return "Lado ESQUERDO vai para BAIXO";
      case "L'": return "Lado ESQUERDO vai para CIMA";
      case "L2": return "Lado ESQUERDO dá MEIA-VOLTA (180°)";
      
      case "F": return "Gire a face da FRENTE no sentido HORÁRIO";
      case "F'": return "Gire a face da FRENTE no sentido ANTI-HORÁRIO";
      case "F2": return "Face da FRENTE dá MEIA-VOLTA (180°)";
      
      case "B": return "Gire a face de TRÁS (horário olhando para ela)";
      case "B'": return "Gire a face de TRÁS (anti-horário olhando para ela)";
      case "B2": return "Face de TRÁS dá MEIA-VOLTA (180°)";
      default: return move;
    }
  };

  const currentStep = solutionSteps[currentStepIndex];

  return (
    <div className="min-h-screen bg-gray-900 text-white font-sans pb-20">
      <div className="max-w-4xl mx-auto px-4 py-8 relative">
        <h1 className="text-3xl font-bold text-center tracking-tight mb-8">
          Resolvedor de Cubo Mágico 3x3
        </h1>

        {screen === "HOME" && (
          <div className="flex flex-col items-center justify-center space-y-6 mt-16 animate-in fade-in zoom-in duration-500">
            <div className="p-8 bg-gray-800 rounded-2xl shadow-xl shadow-black/20 text-center w-full max-w-lg">
              <div className="w-16 h-16 bg-blue-500 rounded-xl flex items-center justify-center text-white p-3 mx-auto mb-6 transform rotate-3">
                <Grip size={40} />
              </div>
              <p className="text-gray-300 mb-8 font-medium">
                Envie uma foto mostrando todas as faces do cubo, ou preencha as cores manualmente.
              </p>
              <div className="flex flex-col gap-4">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-blue-600 hover:bg-blue-500 transition-colors py-4 px-6 rounded-xl font-bold text-lg flex items-center justify-center gap-2"
                >
                  <Upload size={24} />
                  Enviar Imagem
                </button>
                <input
                  type="file"
                  accept="image/*"
                  ref={fileInputRef}
                  className="hidden"
                  onChange={handleImageUpload}
                />
                <div className="flex items-center gap-4 text-sm text-gray-500">
                  <div className="flex-1 border-t border-gray-700"></div>
                  <span>OU</span>
                  <div className="flex-1 border-t border-gray-700"></div>
                </div>
                <button
                  onClick={handleManualEntry}
                  className="bg-gray-700 hover:bg-gray-600 transition-colors py-4 px-6 rounded-xl font-bold text-lg"
                >
                  Preencher Manualmente
                </button>
              </div>
            </div>
            {errorMsg && (
              <div className="p-4 bg-red-900/50 border border-red-500 text-red-200 rounded-xl mt-4 max-w-lg text-center animate-in fade-in slide-in-from-bottom-2">
                {errorMsg}
              </div>
            )}
          </div>
        )}

        {screen === "ANALYZING" && (
          <div className="flex flex-col items-center justify-center space-y-6 mt-32 text-center animate-in fade-in duration-500">
            <Loader2 className="w-16 h-16 animate-spin text-blue-500" />
            <p className="text-xl font-medium text-gray-300">Analisando imagem com o Gemini...</p>
          </div>
        )}

        {screen === "EDITOR" && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-2xl mx-auto">
            <div className="mb-6 text-center">
              <p className="text-gray-400 mb-2">Clique nos quadrados para alterar a cor.</p>
            </div>
            {errorMsg && (
              <div className="p-4 mb-6 bg-red-900/30 border border-red-700 text-red-300 rounded-xl text-center">
                {errorMsg}
              </div>
            )}
            <div className="flex flex-col items-center gap-6 select-none relative mb-12 overflow-x-auto pb-4">
              <div className="grid grid-cols-4 gap-1 sm:gap-2 w-max mx-auto">
                <div />
                <FaceGrid face="U" title="Cima (U)" data={cubeState.U} onSquareClick={(i) => cycleColor("U", i)} />
                <div />
                <div />
                
                <FaceGrid face="L" title="Esquerda (L)" data={cubeState.L} onSquareClick={(i) => cycleColor("L", i)} />
                <FaceGrid face="F" title="Frente (F)" data={cubeState.F} onSquareClick={(i) => cycleColor("F", i)} />
                <FaceGrid face="R" title="Direita (R)" data={cubeState.R} onSquareClick={(i) => cycleColor("R", i)} />
                <FaceGrid face="B" title="Trás (B)" data={cubeState.B} onSquareClick={(i) => cycleColor("B", i)} />
                
                <div />
                <FaceGrid face="D" title="Baixo (D)" data={cubeState.D} onSquareClick={(i) => cycleColor("D", i)} />
                <div />
                <div />
              </div>
            </div>
            <div className="flex justify-between max-w-sm mx-auto w-full px-4">
              <button
                onClick={() => { setScreen("HOME"); setErrorMsg(""); }}
                className="px-6 py-3 rounded-xl bg-gray-800 text-gray-300 hover:bg-gray-700 font-medium"
              >
                Voltar
              </button>
              <button
                onClick={validateAndSolve}
                className="px-6 py-3 rounded-xl bg-blue-600 text-white hover:bg-blue-500 font-bold shadow-lg shadow-blue-500/20"
              >
                Resolver
              </button>
            </div>
          </div>
        )}

        {screen === "SOLVER" && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 mt-4">
            {solutionSteps.length === 0 || currentStepIndex >= solutionSteps.length ? (
              <div className="text-center bg-gray-800 p-12 rounded-3xl mt-12 mx-auto shadow-2xl shadow-green-500/10 border border-green-900/50 max-w-lg">
                <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center text-green-500 mx-auto mb-6">
                  <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h2 className="text-4xl font-black text-white mb-4">Cubo resolvido!</h2>
                <button
                  onClick={() => { setScreen("HOME"); setCubeState(DEFAULT_CUBE); }}
                  className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-4 rounded-xl font-bold flex items-center gap-2 mx-auto mt-8 transition-transform active:scale-95"
                >
                  <RefreshCcw size={20} />
                  Resolver Outro
                </button>
              </div>
            ) : (
              <div className="w-full">
                {/* Header Progress */}
                <div className="bg-gray-800 rounded-2xl p-4 mb-6 border border-gray-700 flex items-center justify-between shadow-md max-w-3xl mx-auto">
                   <div className="flex-1 mr-4">
                     <p className="text-blue-400 font-bold text-sm tracking-wide mb-2 uppercase">
                        Passo {currentStepIndex + 1} de {solutionSteps.length}
                     </p>
                     <div className="h-2 bg-gray-900 rounded-full overflow-hidden w-full">
                       <div 
                         className="h-full bg-blue-500 transition-all duration-300 rounded-full shadow-[0_0_10px_rgba(59,130,246,0.8)]" 
                         style={{ width: `${((currentStepIndex + 1) / solutionSteps.length) * 100}%` }} 
                       />
                     </div>
                   </div>
                   <span className="bg-gray-900 px-4 py-2 rounded-xl text-2xl font-mono font-bold border border-gray-700">
                     {currentStep.move}
                   </span>
                </div>

                {/* Instruction Cards */}
                <div className="flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-6 mb-8 mt-8">
                  {/* Action Panel */}
                  <div className="flex-1 w-full max-w-md flex flex-col items-center justify-between p-6 bg-gray-800 rounded-3xl shadow-xl border-2 border-yellow-500/30">
                    <h3 className="text-yellow-400 font-bold mb-6 flex items-center gap-2 text-lg">
                      <Zap size={20}/> O que fazer agora
                    </h3>
                    
                    <div className="mb-6 p-4 bg-gray-900/50 rounded-2xl w-full flex justify-center flex-1 items-center">
                      <MoveVisualizer move={currentStep.move} />
                    </div>
                    
                    <p className="text-2xl font-semibold text-white text-center leading-relaxed">
                      {getSimpleInstruction(currentStep.move)}
                    </p>
                  </div>

                  {/* Result Panel */}
                  <div className="flex-1 w-full max-w-md flex flex-col items-center justify-between py-6 px-4 bg-gray-800/80 rounded-3xl shadow-lg border border-gray-700">
                    <h3 className="text-blue-400 font-bold mb-6 flex items-center gap-2 text-lg">
                      <Check size={20}/> Como deve ficar
                    </h3>
                    <div className="w-full overflow-x-auto pb-4 pt-2 flex-1 flex items-center justify-center">
                       <Cube2DView cubeState={stringToCubeState(currentStep.cubeString, faceColorMapping)} />
                    </div>
                  </div>
                </div>

                {/* Controls */}
                <div className="flex items-center justify-center gap-4 max-w-xl mx-auto w-full px-4">
                  <button
                    disabled={currentStepIndex === 0}
                    onClick={() => setCurrentStepIndex((p) => Math.max(0, p - 1))}
                    className="px-6 py-4 w-1/3 bg-gray-700 text-white rounded-2xl hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed font-bold transition-all active:scale-95 shadow-md flex items-center justify-center gap-2"
                  >
                    <ArrowLeft size={20} /> Voltar
                  </button>
                  <button
                    onClick={() => setCurrentStepIndex((p) => Math.min(solutionSteps.length, p + 1))}
                    className="flex-1 py-4 bg-blue-600 text-white rounded-2xl hover:bg-blue-500 font-bold shadow-xl shadow-blue-500/20 text-lg flex items-center justify-center gap-2 transition-all active:scale-95"
                  >
                    Feito, avançar! <ArrowRight size={24} />
                  </button>
                </div>
                
                <div className="mt-12 text-center pb-8">
                   <button
                    onClick={() => { setScreen("EDITOR"); }}
                    className="text-gray-500 hover:text-gray-300 transition-colors text-sm font-medium border-b border-gray-700 pb-1"
                  >
                    Encerrar e voltar ao editor
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// =====================================
// Helper Visual Components
// =====================================

function FaceGrid({ face, title, data, onSquareClick, size = "normal" }: { 
  face: string, 
  title: string, 
  data: FaceArray, 
  onSquareClick?: (index: number) => void,
  size?: "normal" | "small"
}) {
  const squareClass = size === "small" 
     ? "w-6 h-6 sm:w-8 sm:h-8" 
     : "w-9 h-9 sm:w-12 sm:h-12";
  
  return (
    <div className="flex flex-col items-center">
      {size === "normal" && <span className="text-xs font-bold text-gray-500 mb-1">{title}</span>}
      <div className="grid grid-cols-3 gap-0.5 sm:gap-1 bg-gray-950 p-1 rounded-lg border border-gray-800">
        {data.map((color, i) => (
          <div
            key={i}
            onClick={() => onSquareClick && onSquareClick(i)}
            className={`${squareClass} border border-gray-900 rounded-sm ${onSquareClick ? 'cursor-pointer' : ''} shadow-inner relative flex items-center justify-center group`}
            style={{ backgroundColor: COLOR_MAPPING[color] }}
          >
             {color === 'incerto' && (
                <span className="text-gray-900 text-lg font-bold opacity-30 select-none">?</span>
             )}
             {i === 4 && size === "normal" && (
                <div className="absolute inset-1 sm:inset-2 border-2 border-dashed border-gray-900/50 rounded-sm pointer-events-none" />
             )}
             {onSquareClick && <div className="absolute inset-0 bg-white/0 group-hover:bg-white/20 transition-colors pointer-events-none rounded-sm"></div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function stringToCubeState(str: string, mapping: Record<string, string>): CubeState {
  const getFaceColors = (start: number) => {
     return str.substring(start, start + 9).split('').map(char => mapping[char] || "incerto");
  }
  return {
    U: getFaceColors(0),
    R: getFaceColors(9),
    F: getFaceColors(18),
    D: getFaceColors(27),
    L: getFaceColors(36),
    B: getFaceColors(45),
  };
}

function Cube2DView({ cubeState }: { cubeState: CubeState }) {
  return (
    <div className="flex flex-col items-center select-none w-max mx-auto transform scale-90 sm:scale-100 origin-center">
      <div className="grid grid-cols-4 gap-1 w-max mx-auto">
        <div />
        <FaceGrid face="U" title="U" data={cubeState.U} size="small" />
        <div />
        <div />
        
        <FaceGrid face="L" title="L" data={cubeState.L} size="small" />
        <FaceGrid face="F" title="F" data={cubeState.F} size="small" />
        <FaceGrid face="R" title="R" data={cubeState.R} size="small" />
        <FaceGrid face="B" title="B" data={cubeState.B} size="small" />
        
        <div />
        <FaceGrid face="D" title="D" data={cubeState.D} size="small" />
        <div />
        <div />
      </div>
    </div>
  )
}

const MoveVisualizer = ({ move }: { move: string }) => {
  const base = move[0];
  const prime = move.includes("'");
  const double = move.includes("2");

  const arrowClass = "text-white drop-shadow-[0_0_8px_rgba(0,0,0,1)] w-8 h-8";
  
  return (
    <div className="w-32 h-32 bg-gray-900 border-2 border-gray-600 rounded-xl relative overflow-hidden grid grid-cols-3 grid-rows-3 gap-0.5 p-0.5 shadow-2xl">
      {Array.from({length: 9}).map((_, i) => (
         <div key={i} className="bg-gray-700/80 rounded-sm" />
      ))}
      
      {base === 'R' && (
        <div className="absolute right-0 top-0 bottom-0 w-[33.33%] bg-yellow-400/40 flex flex-col items-center justify-center border-l-2 border-yellow-400/60 shadow-[0_0_15px_rgba(250,204,21,0.5)]">
           {double ? <><ArrowUp className={arrowClass}/><ArrowUp className={arrowClass}/></> : 
             prime ? <ArrowDown className={arrowClass}/> : <ArrowUp className={arrowClass}/>}
        </div>
      )}
      
      {base === 'L' && (
        <div className="absolute left-0 top-0 bottom-0 w-[33.33%] bg-yellow-400/40 flex flex-col items-center justify-center border-r-2 border-yellow-400/60 shadow-[0_0_15px_rgba(250,204,21,0.5)]">
           {double ? <><ArrowDown className={arrowClass}/><ArrowDown className={arrowClass}/></> : 
             prime ? <ArrowUp className={arrowClass}/> : <ArrowDown className={arrowClass}/>}
        </div>
      )}

      {base === 'U' && (
        <div className="absolute left-0 right-0 top-0 h-[33.33%] bg-yellow-400/40 flex items-center justify-center border-b-2 border-yellow-400/60 shadow-[0_0_15px_rgba(250,204,21,0.5)]">
           {double ? <><ArrowLeft className={arrowClass}/><ArrowLeft className={arrowClass}/></> : 
             prime ? <ArrowRight className={arrowClass}/> : <ArrowLeft className={arrowClass}/>}
        </div>
      )}
      
      {base === 'D' && (
        <div className="absolute left-0 right-0 bottom-0 h-[33.33%] bg-yellow-400/40 flex items-center justify-center border-t-2 border-yellow-400/60 shadow-[0_0_15px_rgba(250,204,21,0.5)]">
           {double ? <><ArrowRight className={arrowClass}/><ArrowRight className={arrowClass}/></> : 
             prime ? <ArrowLeft className={arrowClass}/> : <ArrowRight className={arrowClass}/>}
        </div>
      )}

      {base === 'F' && (
        <div className="absolute inset-0 bg-blue-500/40 flex flex-col items-center justify-center border-2 border-blue-400/60 shadow-[inset_0_0_20px_rgba(59,130,246,0.5)]">
           <span className="text-white font-bold text-[10px] bg-black/50 px-1 rounded absolute top-1">FRENTE</span>
           <div className="flex">
             {double ? <><RotateCw className={arrowClass}/><RotateCw className={arrowClass}/></> :
               prime ? <RotateCcw className={arrowClass} style={{width:50,height:50}}/> : <RotateCw className={arrowClass} style={{width:50,height:50}}/>}
           </div>
        </div>
      )}

      {base === 'B' && (
        <div className="absolute inset-0 bg-green-500/40 flex flex-col items-center justify-center border-2 border-green-400/60 shadow-[inset_0_0_20px_rgba(34,197,94,0.5)]">
           <span className="text-white font-bold text-[10px] bg-black/60 px-1 rounded absolute top-1">TRÁS</span>
           <div className="flex">
             {double ? <><RotateCw className={arrowClass}/><RotateCw className={arrowClass}/></> :
               prime ? <RotateCcw className={arrowClass} style={{width:50,height:50}}/> : <RotateCw className={arrowClass} style={{width:50,height:50}}/>}
           </div>
        </div>
      )}
    </div>
  )
}

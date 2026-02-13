import { useState, useEffect } from "react";
import { db } from "../config/firebase";
import { collection, query, orderBy, onSnapshot, doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { useAuth } from "../contexts/AuthContext";
import toast from 'react-hot-toast';
import { 
    ClipboardList, Stethoscope, XCircle, CheckCircle2, Siren, Calculator, Clock,
    Megaphone, PlayCircle, RotateCcw, UserX, Trash2
} from "lucide-react";
import ConfirmationModal from "../components/ConfirmationModal";

export default function Triage() {
    const { currentUser } = useAuth();
    
    // --- ESTADOS GERAIS ---
    const [patients, setPatients] = useState([]);
    const [selectedPatient, setSelectedPatient] = useState(null);
    const [loading, setLoading] = useState(false);
    const [now, setNow] = useState(new Date());

    // --- ESTADOS DO MODAL DE CONFIRMAÇÃO ---
    const [confirmModal, setConfirmModal] = useState({ 
        isOpen: false, 
        title: "", 
        message: "", 
        onConfirm: () => {}, // Inicializa com função vazia para evitar erro
        isDangerous: false, 
        confirmText: "Confirmar" 
    });

    const requestConfirmation = ({ title, message, onConfirm, isDangerous = false, confirmText = "Confirmar" }) => {
        setConfirmModal({ 
            isOpen: true, 
            title, 
            message, 
            onConfirm, // AQUI ESTAVA O ERRO: Agora passamos onConfirm corretamente
            isDangerous, 
            confirmText 
        });
    };

    // --- ESTADOS DO FORMULÁRIO ---
    const [selectedRisk, setSelectedRisk] = useState(null);
    const [demographics, setDemographics] = useState({ sex: "", isPriority: false });
    const [vitals, setVitals] = useState({ weight: "", height: "", pas: "", pad: "", temp: "", hr: "", rr: "", hgt: "", spo2: "", spo2_complement: "" });
    const [gcs, setGcs] = useState({ eye: "", verbal: "", motor: "", ntEye: false, ntVerbal: false, ntMotor: false, total: "" });
    const [history, setHistory] = useState({ mainComplaint: "", notes: "", comorbidities: "", allergies: "" });

    // --- CONFIGURAÇÕES ---
    const vitalLimits = { weight: 600, height: 250, pas: 300, pad: 200, temp: 45, hr: 300, rr: 100, hgt: 700, spo2: 100 };
    
    const handleVitalChange = (field, value) => {
        if (value === "") { setVitals(prev => ({ ...prev, [field]: "" })); return; }
        let numValue = parseFloat(value);
        if (numValue < 0) numValue = 0;
        if (vitalLimits[field] && numValue > vitalLimits[field]) numValue = vitalLimits[field];
        setVitals(prev => ({ ...prev, [field]: numValue }));
    };

    const gcsOptions = { eye: [{val:4,label:"4 - Espontânea"},{val:3,label:"3 - Ao comando"},{val:2,label:"2 - À dor"},{val:1,label:"1 - Ausente"}], verbal: [{val:5,label:"5 - Orientado"},{val:4,label:"4 - Confuso"},{val:3,label:"3 - Inapropriado"},{val:2,label:"2 - Ininteligível"},{val:1,label:"1 - Ausente"}], motor: [{val:6,label:"6 - Obedece"},{val:5,label:"5 - Localiza"},{val:4,label:"4 - Retirada"},{val:3,label:"3 - Flexão anormal"},{val:2,label:"2 - Extensão anormal"},{val:1,label:"1 - Ausente"}] };
    
    useEffect(() => { const eyeVal = gcs.ntEye?0:parseInt(gcs.eye||0); const verbVal = gcs.ntVerbal?0:parseInt(gcs.verbal||0); const motVal = gcs.ntMotor?0:parseInt(gcs.motor||0); let totalText = ""; if (gcs.ntEye||gcs.ntVerbal||gcs.ntMotor) { totalText = "NT"; } else if (gcs.eye&&gcs.verbal&&gcs.motor) { totalText = (eyeVal+verbVal+motVal).toString(); } setGcs(prev => ({ ...prev, total: totalText })); }, [gcs.eye, gcs.verbal, gcs.motor, gcs.ntEye, gcs.ntVerbal, gcs.ntMotor]);
    
    const riskLevels = [{ id: 1, label: "EMERGÊNCIA", color: "bg-red-600", border: "border-red-600" }, { id: 2, label: "MUITO URGENTE", color: "bg-orange-500", border: "border-orange-500" }, { id: 3, label: "URGENTE", color: "bg-yellow-400", border: "border-yellow-400" }, { id: 4, label: "POUCO URGENTE", color: "bg-green-600", border: "border-green-600" }, { id: 5, label: "NÃO URGENTE", color: "bg-blue-500", border: "border-blue-500" }, { id: 6, label: "ELETIVO/PROC.", color: "bg-white", border: "border-gray-300", isWhite: true }];

    // --- LISTENERS ---
    useEffect(() => { const timer = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(timer); }, []);
    
    const getWaitInfo = (timestamp) => { 
        if (!timestamp) return { time: '--:--', wait: '-' }; 
        const arrivalDate = new Date(timestamp.seconds * 1000); 
        const timeStr = arrivalDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); 
        const diffMs = now - arrivalDate; 
        const diffMins = Math.floor(diffMs / 60000); 
        let waitStr = diffMins < 60 ? `${diffMins} min` : `${Math.floor(diffMins / 60)}h ${diffMins % 60}m`; 
        return { time: timeStr, wait: waitStr }; 
    };
    
    // Listener da Fila
    useEffect(() => { 
        if (!currentUser) return; 
        const q = query(collection(db, `establishments/${currentUser.uid}/patients`), orderBy("receptionTimestamp", "asc")); 
        const unsubscribe = onSnapshot(q, (snapshot) => { 
            const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })); 
            setPatients(list.filter(p => ['aguardando-triagem', 'chamado-triagem', 'em-triagem'].includes(p.status))); 
        }); 
        return () => unsubscribe(); 
    }, [currentUser]);

    // --- SINCRONIZAÇÃO DO PACIENTE ATIVO ---
    useEffect(() => {
        if (selectedPatient) {
            const updated = patients.find(p => p.id === selectedPatient.id);
            if (updated) {
                // Atualiza o objeto local para ter o status mais recente do banco
                setSelectedPatient(prev => ({ ...prev, ...updated }));
            }
        }
    }, [patients]);

    // --- AÇÕES DE FLUXO ---

    // 1. Chamar
    const handleCall = async (patient, e) => {
        if(e) e.stopPropagation();
        await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), { 
            status: 'chamado-triagem', 
            callTimestamp: serverTimestamp() 
        });
        toast.success(`Chamando ${patient.name}...`);
    };

    // 2. Cancelar Chamado
    const handleCancelCall = async (patient, e) => {
        if(e) e.stopPropagation();
        await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), { 
            status: 'aguardando-triagem' 
        });
        toast("Chamado cancelado", { icon: '↩️' });
    };

    // 3. Atender (Iniciar Triagem)
    const handleDirectAttend = async (patient, e) => {
        if(e) e.stopPropagation();
        
        // Resetar campos
        setVitals({ weight: "", height: "", pas: "", pad: "", temp: "", hr: "", rr: "", hgt: "", spo2: "", spo2_complement: "" });
        setGcs({ eye: "", verbal: "", motor: "", ntEye: false, ntVerbal: false, ntMotor: false, total: "" });
        setHistory({ mainComplaint: "", notes: "", comorbidities: "", allergies: "" });
        
        // Carrega dados existentes
        setDemographics({ 
            sex: patient.sex || "", 
            isPriority: patient.isPriority || false 
        });
        setSelectedRisk(null);

        // Atualiza status no banco
        await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), { 
            status: 'em-triagem',
            triagedBy: currentUser.uid 
        });
        
        setSelectedPatient({ ...patient, status: 'em-triagem' });
        toast.success("Iniciando triagem");
    };

    // 4. Cancelar Atendimento (Botão na Lista - "X")
    const handleCancelAttendance = async (patient, e) => {
        if(e) e.stopPropagation();
        requestConfirmation({
            title: "Cancelar Triagem?",
            message: `O paciente ${patient.name} voltará para a fila de espera.`,
            isDangerous: true,
            confirmText: "Cancelar Atendimento",
            onConfirm: async () => { // CORRIGIDO: onConfirm
                await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), { 
                    status: 'aguardando-triagem',
                    triagedBy: null
                });
                if(selectedPatient?.id === patient.id) setSelectedPatient(null);
                toast.success("Atendimento cancelado");
            }
        });
    };

    // 5. Evasão
    const handleNoShow = async (patient, e) => {
        if(e) e.stopPropagation();
        requestConfirmation({
            title: "Marcar Evasão?",
            message: `Paciente ${patient.name} não compareceu à triagem?`,
            isDangerous: true,
            confirmText: "Confirmar Evasão",
            onConfirm: async () => { // CORRIGIDO: onConfirm
                await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), { 
                    status: 'evasao-triagem', 
                    finishTimestamp: serverTimestamp(),
                    triagedBy: currentUser.uid 
                });
                if(selectedPatient?.id === patient.id) setSelectedPatient(null);
                toast.success("Marcado como evasão.");
            }
        });
    };

    // 6. Excluir (Erro)
    const handleDeleteError = async (patient, e) => {
        if(e) e.stopPropagation();
        requestConfirmation({
            title: "Excluir Registro?",
            message: "Use apenas se foi um erro de cadastro da recepção.",
            isDangerous: true,
            confirmText: "Excluir",
            onConfirm: async () => { // CORRIGIDO: onConfirm
                await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), { 
                    status: 'cancelado-erro-cadastro', 
                    canceledBy: currentUser.uid, 
                    canceledAt: serverTimestamp() 
                });
                if(selectedPatient?.id === patient.id) setSelectedPatient(null);
                toast.success("Registro excluído.");
            }
        });
    };

    // 7. Finalizar Triagem (Botão do Formulário)
    const handleFinishTriage = async () => {
        if (!selectedPatient) return;
        if (!selectedRisk) return toast.error("Selecione uma Classificação de Risco.");
        if (!history.mainComplaint) return toast.error("A Queixa Principal é obrigatória.");
        if (!demographics.sex) return toast.error("Selecione o sexo do paciente.");

        requestConfirmation({
            title: "Finalizar Triagem?",
            message: "O paciente será encaminhado para a fila médica.",
            confirmText: "Finalizar",
            onConfirm: async () => { // CORRIGIDO: onConfirm
                setLoading(true);
                try {
                    await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, selectedPatient.id), {
                        status: 'aguardando-atendimento',
                        priority: selectedRisk,
                        sex: demographics.sex,
                        isPriority: demographics.isPriority,
                        triageTimestamp: serverTimestamp(),
                        triagedBy: currentUser.uid,
                        triageData: { vitals, gcs, history }
                    });
                    setSelectedPatient(null);
                    toast.success("Triagem finalizada!");
                } catch (error) {
                    toast.error("Erro ao salvar.");
                } finally {
                    setLoading(false);
                }
            }
        });
    };

    // 8. Cancelar no Formulário (Botão do Formulário)
    const handleCancelForm = () => { 
        requestConfirmation({ 
            title: "Cancelar Atendimento?", 
            message: "O paciente voltará para a fila e os dados digitados serão perdidos.", 
            isDangerous: true,
            confirmText: "Sim, Cancelar",
            onConfirm: async () => { // CORRIGIDO: onConfirm
                // Reverte para aguardando se estiver em triagem
                if (selectedPatient && selectedPatient.status === 'em-triagem') {
                    await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, selectedPatient.id), { 
                        status: 'aguardando-triagem',
                        triagedBy: null
                    });
                }
                setSelectedPatient(null); 
                toast("Atendimento cancelado.");
            }
        }); 
    };

    // --- RENDERIZAÇÃO DOS BOTÕES DA FILA ---
    const RenderActionButtons = ({ patient }) => {
        // Cenario 1: EM ATENDIMENTO
        if (patient.status === 'em-triagem') {
            return (
                <div className="flex gap-2 w-full mt-2 border-t pt-2">
                    <div className="flex-1 bg-green-50 border border-green-200 text-green-700 text-center py-2 rounded text-sm font-bold flex items-center justify-center gap-2">
                        <PlayCircle className="h-4 w-4 animate-pulse" /> Em Triagem
                    </div>
                    <button onClick={(e) => handleCancelAttendance(patient, e)} title="Cancelar e devolver p/ fila" className="bg-red-100 text-red-600 px-3 rounded hover:bg-red-200 border border-red-200">
                        <XCircle className="h-5 w-5" />
                    </button>
                </div>
            );
        }

        // Cenario 2: CHAMADO
        if (patient.status === 'chamado-triagem') {
            return (
                <div className="flex gap-1 w-full flex-wrap justify-end mt-2 border-t pt-2">
                    <button onClick={(e) => handleCall(patient, e)} title="Chamar Novamente" className="p-2 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 border border-blue-200"><Megaphone className="h-4 w-4" /></button>
                    <button onClick={(e) => handleDirectAttend(patient, e)} title="Atender Agora" className="p-2 bg-green-100 text-green-700 rounded hover:bg-green-200 border border-green-200"><PlayCircle className="h-4 w-4" /></button>
                    <button onClick={(e) => handleCancelCall(patient, e)} title="Cancelar Chamado" className="p-2 bg-yellow-100 text-yellow-700 rounded hover:bg-yellow-200 border border-yellow-200"><RotateCcw className="h-4 w-4" /></button>
                    <button onClick={(e) => handleNoShow(patient, e)} title="Não Compareceu" className="p-2 bg-gray-200 text-gray-600 rounded hover:bg-gray-300 border border-gray-300"><UserX className="h-4 w-4" /></button>
                    <button onClick={(e) => handleDeleteError(patient, e)} title="Excluir" className="p-2 bg-red-100 text-red-600 rounded hover:bg-red-200 border border-red-200"><Trash2 className="h-4 w-4" /></button>
                </div>
            );
        }

        // Cenario 3: AGUARDANDO
        return (
            <div className="flex gap-2 w-full mt-2 border-t pt-2">
                <button onClick={(e) => handleCall(patient, e)} className="flex-1 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 font-medium text-sm flex justify-center items-center gap-2 shadow-sm">
                    <Megaphone className="h-4 w-4" /> Chamar
                </button>
                <button onClick={(e) => handleDirectAttend(patient, e)} title="Atender sem chamar" className="px-3 bg-green-100 text-green-700 rounded hover:bg-green-200 border border-green-200">
                    <PlayCircle className="h-5 w-5" />
                </button>
                <button onClick={(e) => handleDeleteError(patient, e)} title="Excluir (Erro)" className="px-3 bg-gray-100 text-gray-500 rounded hover:bg-red-100 hover:text-red-600 border border-gray-200">
                    <Trash2 className="h-4 w-4" />
                </button>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-gray-100 p-4 flex flex-col md:flex-row gap-4">
            
            {/* COLUNA 1: Fila de Triagem */}
            <div className="md:w-1/3 bg-white rounded-lg shadow-md overflow-hidden h-[88vh] flex flex-col">
                <div className="p-4 border-b bg-blue-50 border-blue-100">
                    <h2 className="text-lg font-bold text-blue-800 flex items-center gap-2">
                        <ClipboardList className="h-5 w-5"/> Fila Triagem ({patients.length})
                    </h2>
                </div>
                <div className="overflow-y-auto flex-1 p-2 space-y-2">
                    {patients.length === 0 && <p className="text-center text-gray-500 mt-10">Fila vazia.</p>}
                    
                    {patients.map(p => {
                        const { time, wait } = getWaitInfo(p.receptionTimestamp);
                        const borderClass = p.isPriority ? 'border-red-400 border-l-4' : 'border-blue-200 border-l-4';
                        
                        return (
                            <div 
                                key={p.id} 
                                onClick={() => handleDirectAttend(p)}
                                className={`rounded-r-lg p-3 cursor-pointer shadow-sm bg-white hover:bg-gray-50 transition-all ${borderClass} ${p.status === 'chamado-triagem' ? 'bg-yellow-50 ring-1 ring-yellow-300' : ''}`}
                            >
                                <div className="flex justify-between items-start mb-1">
                                    <div className="w-full">
                                        <div className="flex items-center justify-between mb-1">
                                            {p.isPriority ? 
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700 flex items-center gap-1"><Siren className="h-3 w-3"/> PRIORIDADE</span> 
                                                : 
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">NORMAL</span>
                                            }
                                            <div className="flex items-center gap-1 text-xs text-blue-700 font-bold">
                                                <Clock className="h-3 w-3" />
                                                <span>{time} ({wait})</span>
                                            </div>
                                        </div>
                                        <h3 className="font-bold text-gray-800 text-lg leading-tight truncate">{p.name}</h3>
                                        <div className="flex justify-between items-center mt-1">
                                            <p className="text-xs text-gray-500">{p.sex === 'M' ? 'Masc' : (p.sex === 'F' ? 'Fem' : 'Indet')} • {p.age}</p>
                                            {p.status === 'chamado-triagem' && <span className="text-[10px] font-black bg-yellow-300 text-yellow-900 px-2 py-0.5 rounded animate-pulse shadow-sm">CHAMADO</span>}
                                        </div>
                                    </div>
                                </div>
                                <RenderActionButtons patient={p} />
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* COLUNA 2: Área de Trabalho (Formulário) */}
            <div className="md:w-2/3">
                {selectedPatient ? (
                    <div className="bg-white p-6 rounded-lg shadow-md h-full overflow-y-auto flex flex-col">
                        
                        {/* Header */}
                        <div className="mb-4 pb-2 border-b flex justify-between items-start">
                            <div><h2 className="text-2xl font-bold text-gray-800">{selectedPatient.name}</h2><p className="text-gray-500 text-sm">#{selectedPatient.visitId}</p></div>
                            <div className="flex gap-4 items-center bg-gray-50 p-2 rounded border">
                                <div className="flex gap-2"><label><input type="radio" name="sex" value="M" checked={demographics.sex === 'M'} onChange={e => setDemographics({...demographics, sex: e.target.value})} className="mr-1" /> Masc</label><label><input type="radio" name="sex" value="F" checked={demographics.sex === 'F'} onChange={e => setDemographics({...demographics, sex: e.target.value})} className="mr-1" /> Fem</label><label><input type="radio" name="sex" value="I" checked={demographics.sex === 'I'} onChange={e => setDemographics({...demographics, sex: e.target.value})} className="mr-1" /> Indet.</label></div>
                                <div className="border-l pl-4"><label className="flex items-center gap-1 font-bold text-red-600 cursor-pointer"><input type="checkbox" checked={demographics.isPriority} onChange={e => setDemographics({...demographics, isPriority: e.target.checked})} className="h-4 w-4" /><Siren className="h-4 w-4" /> Prioridade</label></div>
                            </div>
                        </div>

                        {/* Sinais Vitais */}
                        <div className="bg-slate-50 p-3 rounded border border-slate-200 mb-4">
                            <h3 className="text-xs font-bold text-slate-500 uppercase mb-2 flex gap-1"><Stethoscope className="h-3 w-3"/> Sinais Vitais</h3>
                            <div className="flex flex-wrap items-end gap-3 text-sm">
                                <div className="w-16"><label className="block text-xs">Peso kg</label><input type="number" className="w-full border rounded p-1 text-center" value={vitals.weight} onChange={e => handleVitalChange("weight", e.target.value)} /></div>
                                <div className="w-16"><label className="block text-xs">Est. cm</label><input type="number" className="w-full border rounded p-1 text-center" value={vitals.height} onChange={e => handleVitalChange("height", e.target.value)} /></div>
                                <div className="flex items-end gap-1"><div className="w-14"><label className="block text-xs text-center">PAS</label><input type="number" className="w-full border rounded p-1 text-center" placeholder="120" value={vitals.pas} onChange={e => handleVitalChange("pas", e.target.value)} /></div><span>x</span><div className="w-14"><label className="block text-xs text-center">PAD</label><input type="number" className="w-full border rounded p-1 text-center" placeholder="80" value={vitals.pad} onChange={e => handleVitalChange("pad", e.target.value)} /></div></div>
                                <div className="w-14"><label className="block text-xs">Temp</label><input type="number" className="w-full border rounded p-1 text-center" value={vitals.temp} onChange={e => handleVitalChange("temp", e.target.value)} /></div>
                                <div className="w-14"><label className="block text-xs">FC</label><input type="number" className="w-full border rounded p-1 text-center" value={vitals.hr} onChange={e => handleVitalChange("hr", e.target.value)} /></div>
                                <div className="w-14"><label className="block text-xs">FR</label><input type="number" className="w-full border rounded p-1 text-center" value={vitals.rr} onChange={e => handleVitalChange("rr", e.target.value)} /></div>
                                <div className="w-16"><label className="block text-xs">HGT</label><input type="number" className="w-full border rounded p-1 text-center" value={vitals.hgt} onChange={e => handleVitalChange("hgt", e.target.value)} /></div>
                                <div className="flex items-end gap-1 flex-1 min-w-[120px]"><div className="w-14"><label className="block text-xs">SpO2</label><input type="number" className="w-full border rounded p-1 text-center font-bold text-blue-600" value={vitals.spo2} onChange={e => handleVitalChange("spo2", e.target.value)} /></div><input type="text" className="flex-1 border rounded p-1" placeholder="Compl." value={vitals.spo2_complement} onChange={e => setVitals({...vitals, spo2_complement: e.target.value})} /></div>
                            </div>
                        </div>

                        {/* Glasgow */}
                        <div className="bg-slate-50 p-3 rounded border border-slate-200 mb-4">
                            <div className="flex justify-between items-center mb-2"><h3 className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1"><Calculator className="h-3 w-3"/> Escala de Glasgow: <span className="text-lg text-blue-700 ml-2">{gcs.total || '-'}</span></h3></div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                                <div><div className="flex justify-between mb-1"><label className="text-xs font-bold">Ocular</label><label className="text-xs flex gap-1 cursor-pointer"><input type="checkbox" checked={gcs.ntEye} onChange={e => setGcs({...gcs, ntEye: e.target.checked})} /> NT</label></div><select className="w-full border rounded p-1 disabled:bg-gray-200" disabled={gcs.ntEye} value={gcs.eye} onChange={e => setGcs({...gcs, eye: e.target.value})}><option value="">Selecione...</option>{gcsOptions.eye.map(opt => <option key={opt.val} value={opt.val}>{opt.label}</option>)}</select></div>
                                <div><div className="flex justify-between mb-1"><label className="text-xs font-bold">Verbal</label><label className="text-xs flex gap-1 cursor-pointer"><input type="checkbox" checked={gcs.ntVerbal} onChange={e => setGcs({...gcs, ntVerbal: e.target.checked})} /> NT</label></div><select className="w-full border rounded p-1 disabled:bg-gray-200" disabled={gcs.ntVerbal} value={gcs.verbal} onChange={e => setGcs({...gcs, verbal: e.target.value})}><option value="">Selecione...</option>{gcsOptions.verbal.map(opt => <option key={opt.val} value={opt.val}>{opt.label}</option>)}</select></div>
                                <div><div className="flex justify-between mb-1"><label className="text-xs font-bold">Motora</label><label className="text-xs flex gap-1 cursor-pointer"><input type="checkbox" checked={gcs.ntMotor} onChange={e => setGcs({...gcs, ntMotor: e.target.checked})} /> NT</label></div><select className="w-full border rounded p-1 disabled:bg-gray-200" disabled={gcs.ntMotor} value={gcs.motor} onChange={e => setGcs({...gcs, motor: e.target.value})}><option value="">Selecione...</option>{gcsOptions.motor.map(opt => <option key={opt.val} value={opt.val}>{opt.label}</option>)}</select></div>
                            </div>
                        </div>

                        {/* Anamnese */}
                        <div className="space-y-3 mb-6">
                            <div><label className="block text-sm font-bold text-gray-700">Queixa Principal *</label><input type="text" className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500" value={history.mainComplaint} onChange={e => setHistory({...history, mainComplaint: e.target.value})} /></div>
                            <div><label className="block text-sm text-gray-700">História / Anotações</label><textarea className="w-full p-2 border rounded h-20" value={history.notes} onChange={e => setHistory({...history, notes: e.target.value})} /></div>
                            <div className="flex gap-4"><div className="flex-1"><label className="block text-xs font-bold text-gray-500">Comorbidades</label><input type="text" className="w-full p-2 border rounded" value={history.comorbidities} onChange={e => setHistory({...history, comorbidities: e.target.value})} /></div><div className="flex-1"><label className="block text-xs font-bold text-red-500">Alergias</label><input type="text" className="w-full p-2 border rounded text-red-700 font-medium" value={history.allergies} onChange={e => setHistory({...history, allergies: e.target.value})} /></div></div>
                        </div>

                        {/* Riscos */}
                        <div className="mb-8 text-center">
                            <label className="block text-sm font-bold text-gray-700 mb-4">Classificação de Risco</label>
                            <div className="flex justify-center gap-4 md:gap-8 flex-wrap">
                                {riskLevels.map((risk) => {
                                    const isSelected = selectedRisk === risk.id;
                                    return (
                                        <div key={risk.id} onClick={() => setSelectedRisk(risk.id)} className="group cursor-pointer flex flex-col items-center gap-2 w-24">
                                            <div className={`w-16 h-16 rounded-full shadow-md transition-all duration-200 border-2 ${risk.color} ${risk.isWhite ? 'border-gray-300' : 'border-transparent'} ${isSelected ? 'ring-4 ring-offset-2 ring-blue-400 scale-110' : 'group-hover:scale-105 opacity-90 group-hover:opacity-100'}`}></div>
                                            <span className={`text-xs font-bold text-center leading-tight ${isSelected ? 'text-blue-800' : 'text-gray-600'}`}>{risk.label}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Ações */}
                        <div className="mt-auto flex justify-end gap-4 pt-4 border-t">
                            <button onClick={handleCancelForm} className="px-6 py-2 border text-gray-700 font-bold rounded hover:bg-gray-100 flex items-center gap-2"><XCircle className="h-5 w-5"/> Cancelar</button>
                            <button onClick={handleFinishTriage} disabled={loading} className="px-8 py-2 bg-indigo-600 text-white font-bold rounded hover:bg-indigo-700 flex items-center gap-2 shadow disabled:opacity-50"><CheckCircle2 className="h-5 w-5"/> {loading ? '...' : 'Finalizar Triagem'}</button>
                        </div>
                    </div>
                ) : (
                    <div className="bg-gray-100 rounded h-full flex flex-col items-center justify-center text-gray-400 border-2 border-dashed"><Stethoscope className="h-20 w-20 mb-4 opacity-30" /><p className="text-xl">Selecione um paciente</p></div>
                )}
            </div>

            {/* MODAL DE CONFIRMAÇÃO */}
            <ConfirmationModal isOpen={confirmModal.isOpen} title={confirmModal.title} message={confirmModal.message} onConfirm={confirmModal.onConfirm} isDangerous={confirmModal.isDangerous} confirmText={confirmModal.confirmText} onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })} />
        </div>
    );
}
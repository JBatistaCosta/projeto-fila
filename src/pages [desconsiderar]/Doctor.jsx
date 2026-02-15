
import { useState, useEffect, useRef } from "react";
import { db } from "../config/firebase";
import { collection, query, orderBy, onSnapshot, doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { useAuth } from "../contexts/AuthContext";
import { useConfirmation } from "../contexts/ConfirmationContext";
import toast from 'react-hot-toast';
import { 
    Stethoscope, FileText, CheckCircle, XCircle, User, Activity, 
    Megaphone, PlayCircle, RotateCcw, UserX, Trash2, Clock, 
    AlertTriangle, Calculator, Scale, ArrowDownToLine,
    Pill, ScrollText, Microscope, Share2
} from "lucide-react";

// Componentes
import PrescriptionList from "../components/Doctor/PrescriptionList";
import PrescriptionModal from "../components/Doctor/PrescriptionModal";

export default function Doctor() {
    const { currentUser } = useAuth();
    const { requestConfirmation } = useConfirmation();

    // --- ESTADOS GERAIS ---
    const [patients, setPatients] = useState([]);
    const [activePatient, setActivePatient] = useState(null);
    const [loading, setLoading] = useState(false);
    
    // --- ESTADOS DE UI ---
    const [now, setNow] = useState(new Date()); 
    const [consultationTime, setConsultationTime] = useState("00:00"); 
    const [activeTab, setActiveTab] = useState("prescriptions");

    // --- ESTADOS DE MODAIS ---
    const [isPrescModalOpen, setIsPrescModalOpen] = useState(false);
    const [editingPrescription, setEditingPrescription] = useState(null);

    // --- CAMPOS SOAP ---
    const notesRef = useRef(null);
    const [clinicalNotes, setClinicalNotes] = useState(""); 
    const [assessment, setAssessment] = useState("");       
    const [cid, setCid] = useState("");                     
    const [diagnosis, setDiagnosis] = useState("");         

    const riskColors = {
        1: { bg: "bg-red-100", border: "border-red-500", text: "text-red-700", label: "EMERGÊNCIA" },
        2: { bg: "bg-orange-100", border: "border-orange-500", text: "text-orange-700", label: "MUITO URGENTE" },
        3: { bg: "bg-yellow-100", border: "border-yellow-500", text: "text-yellow-700", label: "URGENTE" },
        4: { bg: "bg-green-100", border: "border-green-500", text: "text-green-700", label: "POUCO URGENTE" },
        5: { bg: "bg-blue-100", border: "border-blue-500", text: "text-blue-700", label: "NÃO URGENTE" },
        6: { bg: "bg-gray-100", border: "border-gray-400", text: "text-gray-600", label: "ELETIVO" },
    };

    // --- USE EFFECTS ---
    useEffect(() => {
        if (!currentUser) return;
        const q = query(collection(db, `establishments/${currentUser.uid}/patients`), orderBy("triageTimestamp", "asc"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setPatients(list.filter(p => ['aguardando-atendimento', 'chamado-medico', 'em-atendimento'].includes(p.status)).sort((a,b)=>(a.priority||99)-(b.priority||99)));
        });
        return () => unsubscribe();
    }, [currentUser]);

    useEffect(() => {
        if (activePatient) {
            const updated = patients.find(p => p.id === activePatient.id);
            if (updated) {
                setActivePatient(prev => ({ ...updated, doctorNotes: prev.doctorNotes }));
            } else {
                setActivePatient(null);
            }
        }
    }, [patients]);
    
    useEffect(() => {
        let timer;
        if (activePatient?.startAttendanceTimestamp) {
            timer = setInterval(() => {
                const diff = new Date() - new Date(activePatient.startAttendanceTimestamp.seconds * 1000);
                if(diff > 0) setConsultationTime(new Date(diff).toISOString().substr(14, 5));
            }, 1000);
        }
        return () => clearInterval(timer);
    }, [activePatient]);


    // --- HELPERS ---
    const getWaitInfo = (timestamp) => {
        if (!timestamp) return { time: '--:--', wait: '-' };
        const arrivalDate = new Date(timestamp.seconds * 1000);
        const timeStr = arrivalDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const diffMs = new Date() - arrivalDate;
        const diffMins = Math.floor(diffMs / 60000);
        const waitStr = diffMins < 60 ? `${diffMins} min` : `${Math.floor(diffMins / 60)}h ${diffMins % 60}m`;
        return { time: timeStr, wait: waitStr };
    };
    
    const handleImportVitals = () => {
        if (!activePatient?.triageData?.vitals) return;
        const v = activePatient.triageData.vitals;
        const g = activePatient.triageData.gcs;
        let text = "\nSINAIS VITAIS ADMISSIONAIS:\n";
        const parts = [];
        if (v.pas && v.pad) parts.push(`PA: ${v.pas}x${v.pad} mmHg`);
        if (v.hr) parts.push(`FC: ${v.hr} bpm`);
        if (v.rr) parts.push(`FR: ${v.rr} irpm`);
        if (v.temp) parts.push(`Temp: ${v.temp} °C`);
        if (v.hgt) parts.push(`HGT: ${v.hgt} mg/dL`);
        if (v.spo2) parts.push(`SpO2: ${v.spo2}%${v.spo2_complement ? ` (${v.spo2_complement})` : ''}`);
        if (g && g.total) parts.push(`Glasgow: ${g.total} (AO:${g.eye} RV:${g.verbal} RM:${g.motor})`);
        text += parts.join(", ") + ".\n";
        setClinicalNotes(prev => prev + text);
        toast.success("Sinais vitais importados!");
    };

    // --- AÇÕES DO FLUXO ---
    const handleCall = async (patient, e) => { 
        if(e) e.stopPropagation(); 
        await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), { status: 'chamado-medico', doctorCallTimestamp: serverTimestamp(), attendedBy: currentUser.uid });
        toast.success(`Chamando ${patient.name}`);
    };
    
    const handleCancelCall = async (patient, e) => { 
        if(e) e.stopPropagation(); 
        await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), { status: 'aguardando-atendimento', attendedBy: null });
        toast("Chamado cancelado");
    };

    const handleDirectAttend = async (patient, e) => {
        if(e) e.stopPropagation();
        setClinicalNotes(patient.doctorNotes?.evolution || "");
        setAssessment(patient.doctorNotes?.assessment || "");
        setCid(patient.doctorNotes?.cid || "");
        setDiagnosis(patient.doctorNotes?.diagnosis || "");
        setConsultationTime("00:00");
        setActiveTab("prescriptions");
        const updateData = { status: 'em-atendimento', attendedBy: currentUser.uid };
        if (!patient.startAttendanceTimestamp) updateData.startAttendanceTimestamp = serverTimestamp();
        await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), updateData);
        setActivePatient({ ...patient, ...updateData, startAttendanceTimestamp: { seconds: Date.now() / 1000 } });
    };

    const handleCancelAttendance = (patient, e) => {
        if(e) e.stopPropagation();
        requestConfirmation({
            title: "Cancelar Atendimento?",
            message: `O paciente ${patient.name} voltará para a fila de espera.`,
            isDangerous: true,
            confirmText: "Sim, Cancelar",
            onConfirm: async () => {
                await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), { status: 'aguardando-atendimento', attendedBy: null, startAttendanceTimestamp: null });
                if(activePatient?.id === patient.id) setActivePatient(null);
                toast.success("Atendimento cancelado");
            }
        });
    };

    const handleNoShow = (patient, e) => {
        if(e) e.stopPropagation();
        requestConfirmation({
            title: "Marcar Evasão?",
            message: `O paciente ${patient.name} será marcado como "Não Compareceu" e removido da fila.`,
            isDangerous: true,
            confirmText: "Marcar Evasão",
            onConfirm: async () => {
                await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), { status: 'evasao-medico', finishTimestamp: serverTimestamp(), attendedBy: currentUser.uid });
                if(activePatient?.id === patient.id) setActivePatient(null);
                toast.success("Paciente marcado como evasão.");
            }
        });
    };

    const handleDeleteError = (patient, e) => {
        if(e) e.stopPropagation();
        requestConfirmation({
            title: "Excluir Registro?",
            message: "Isso marcará o registro como 'Erro de Cadastro'. Ação recomendada para fichas duplicadas.",
            isDangerous: true,
            confirmText: "Excluir",
            onConfirm: async () => {
                await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, patient.id), { status: 'cancelado-erro-cadastro', canceledBy: currentUser.uid, canceledAt: serverTimestamp(), cancelReason: 'Erro Médico' });
                if(activePatient?.id === patient.id) setActivePatient(null);
                toast.success("Registro excluído.");
            }
        });
    };

    const handleFinish = () => {
        if (!activePatient) return;
        if (!clinicalNotes) return toast.error("A Evolução (campo S/O) é obrigatória para finalizar.");
        requestConfirmation({
            title: "Finalizar Atendimento?",
            message: "O paciente receberá alta do sistema médico e seu prontuário será salvo.",
            confirmText: "Finalizar e Salvar",
            onConfirm: async () => {
                setLoading(true);
                try {
                    await updateDoc(doc(db, `establishments/${currentUser.uid}/patients`, activePatient.id), {
                        status: 'atendido', 
                        finishTimestamp: serverTimestamp(),
                        doctorNotes: { evolution: clinicalNotes, assessment, cid, diagnosis },
                        consultationDuration: consultationTime
                    });
                    setActivePatient(null);
                    toast.success("Atendimento finalizado com sucesso! 🏁");
                } catch(e) { 
                    toast.error("Erro ao finalizar atendimento.");
                } finally { 
                    setLoading(false); 
                }
            }
        });
    };
    
    const handleOpenPrescModal = (presc = null) => { 
        console.log("1. handleOpenPrescModal: Tentando abrir modal. Paciente ativo?", !!activePatient);
        setEditingPrescription(presc); 
        setIsPrescModalOpen(true); 
        console.log("2. handleOpenPrescModal: Estado isPrescModalOpen definido para true.");
        setTimeout(() => {
            console.log("3. handleOpenPrescModal: Verificando estados após um pequeno atraso.");
            console.log("   - isPrescModalOpen:", isPrescModalOpen);
            console.log("   - activePatient:", !!activePatient);
        }, 100);
    };

    const RenderActionButtons = ({ patient }) => {
        if (patient.status === 'em-atendimento') {
            return (
                <div className="flex gap-2 w-full mt-2 border-t pt-2">
                    <div className="flex-1 bg-green-50 border border-green-200 text-green-700 text-center py-2 rounded text-sm font-bold flex items-center justify-center gap-2">
                        <PlayCircle className="h-4 w-4 animate-pulse" /> Em Atendimento
                    </div>
                    <button onClick={(e) => handleCancelAttendance(patient, e)} title="Cancelar e devolver p/ fila" className="bg-red-100 text-red-600 px-3 rounded hover:bg-red-200 border border-red-200">
                        <XCircle className="h-5 w-5" />
                    </button>
                </div>
            );
        }
        if (patient.status === 'chamado-medico') {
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
        return (
            <div className="flex gap-2 w-full mt-2 border-t pt-2">
                <button onClick={(e) => handleCall(patient, e)} className="flex-1 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 font-medium text-sm flex justify-center items-center gap-2 shadow-sm"><Megaphone className="h-4 w-4" /> Chamar</button>
                <button onClick={(e) => handleDirectAttend(patient, e)} title="Atender sem chamar" className="px-3 bg-green-100 text-green-700 rounded hover:bg-green-200 border border-green-200"><PlayCircle className="h-5 w-5" /></button>
                <button onClick={(e) => handleDeleteError(patient, e)} title="Excluir" className="px-3 bg-gray-100 text-gray-500 rounded hover:bg-red-100 hover:text-red-600 border border-gray-200"><Trash2 className="h-4 w-4" /></button>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-gray-100 p-4 flex flex-col md:flex-row gap-4">
            
            <div className="md:w-1/3 bg-white rounded-lg shadow-md overflow-hidden h-[88vh] flex flex-col">
                <div className="p-4 border-b bg-indigo-50 border-indigo-100"><h2 className="text-lg font-bold text-indigo-800 flex items-center gap-2"><Stethoscope className="h-5 w-5" /> Fila Médica ({patients.length})</h2></div>
                <div className="overflow-y-auto flex-1 p-2 space-y-2">
                    {patients.length === 0 && <p className="text-center text-gray-500 mt-10">Nenhum paciente aguardando.</p>}
                    {patients.map(p => {
                        const style = riskColors[p.priority] || riskColors[6];
                        const { time, wait } = getWaitInfo(p.triageTimestamp || p.receptionTimestamp);
                        return (
                            <div key={p.id} onClick={() => handleDirectAttend(p)} className={`border-l-4 rounded-r-lg p-3 cursor-pointer shadow-sm bg-white hover:bg-gray-50 transition-all ${style.border} ${p.status === 'chamado-medico' ? 'ring-2 ring-indigo-400 bg-indigo-50' : ''}`}>
                                <div className="flex justify-between items-start mb-1">
                                    <div className="w-full">
                                        <div className="flex items-center justify-between mb-1">
                                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${style.bg} ${style.text}`}>{style.label}</span>
                                            <div className="flex items-center gap-1 text-xs text-indigo-700 font-bold"><Clock className="h-3 w-3" /><span>{time} ({wait})</span></div>
                                        </div>
                                        <h3 className="font-bold text-gray-800 text-lg leading-tight">{p.name}</h3>
                                        <div className="flex justify-between items-center mt-1">
                                            <p className="text-xs text-gray-500">{p.sex === 'M' ? 'Masc' : 'Fem'} • {p.age}</p>
                                            {p.status === 'chamado-medico' && <span className="text-[10px] font-black bg-yellow-300 text-yellow-900 px-2 py-0.5 rounded animate-pulse shadow-sm">CHAMADO</span>}
                                        </div>
                                    </div>
                                </div>
                                <RenderActionButtons patient={p} />
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="md:w-2/3">
                {activePatient ? (
                    <div className="bg-white p-6 rounded-lg shadow-md h-full overflow-y-auto flex flex-col">
                        
                        <div className="flex justify-between items-start border-b pb-4 mb-4">
                            <div className="flex-1">
                                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2"><User className="h-6 w-6 text-indigo-600"/> {activePatient.name}</h1>
                                <div className="text-sm text-gray-500 mt-1 flex gap-3">
                                    <span>{activePatient.age}</span><span>•</span>
                                    <span>{activePatient.sex === 'M' ? 'Masculino' : 'Feminino'}</span><span>•</span>
                                    <span className={`font-bold ${riskColors[activePatient.priority]?.text}`}>Classificação: {riskColors[activePatient.priority]?.label}</span>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="bg-blue-50 text-blue-800 px-3 py-1 rounded font-mono font-bold">{consultationTime}</div>
                                <button onClick={() => setActivePatient(null)} className="text-gray-400 hover:text-gray-600 flex items-center gap-1"><XCircle className="h-5 w-5"/> Fechar</button>
                            </div>
                        </div>

                        <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 mb-4">
                            <h3 className="text-xs font-bold text-gray-500 uppercase mb-3 flex items-center gap-1"><Activity className="h-4 w-4" /> Dados da Triagem</h3>
                            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2 mb-4 text-xs">
                                <div className="bg-white p-2 rounded border"><span className="block text-gray-400">Peso</span><b>{activePatient.triageData?.vitals?.weight || '-'} kg</b></div>
                                <div className="bg-white p-2 rounded border"><span className="block text-gray-400">PA</span><b>{activePatient.triageData?.vitals?.pas || '-'}/{activePatient.triageData?.vitals?.pad || '-'}</b></div>
                                <div className="bg-white p-2 rounded border"><span className="block text-gray-400">Temp</span><b>{activePatient.triageData?.vitals?.temp || '-'} °C</b></div>
                                <div className="bg-white p-2 rounded border"><span className="block text-gray-400">FC</span><b>{activePatient.triageData?.vitals?.hr || '-'} bpm</b></div>
                                <div className="bg-white p-2 rounded border"><span className="block text-gray-400">FR</span><b>{activePatient.triageData?.vitals?.rr || '-'} irpm</b></div>
                                <div className="bg-white p-2 rounded border"><span className="block text-gray-400">HGT</span><b>{activePatient.triageData?.vitals?.hgt || '-'}</b></div>
                                <div className="bg-white p-2 rounded border">
                                    <span className="block text-gray-400">SpO2</span>
                                    <b className="text-blue-600">{activePatient.triageData?.vitals?.spo2 || '-'}%</b>
                                    {activePatient.triageData?.vitals?.spo2_complement && <span className="block text-[10px] text-gray-500">({activePatient.triageData.vitals.spo2_complement})</span>}
                                </div>
                            </div>
                            <div className="mb-4 flex items-center gap-4 text-sm bg-white p-2 rounded border">
                                <span className="font-bold text-gray-600 flex gap-1"><Calculator className="h-4 w-4"/> Glasgow: {activePatient.triageData?.gcs?.total || '-'}</span>
                                <span className="text-gray-500 text-xs">(O: {activePatient.triageData?.gcs?.eye} | V: {activePatient.triageData?.gcs?.verbal} | M: {activePatient.triageData?.gcs?.motor})</span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <span className="text-xs font-bold text-gray-500 block">Queixa Principal:</span>
                                    <p className="text-gray-800 font-medium text-sm">{activePatient.triageData?.history?.mainComplaint || "Não informado"}</p>
                                </div>
                                <div className="space-y-2">
                                    <div className="text-xs"><span className="font-bold text-gray-500">Comorbidades:</span> <span className="ml-1 text-gray-700">{activePatient.triageData?.history?.comorbidities || "Nega"}</span></div>
                                    <div className="text-xs"><span className="font-bold text-red-500 flex items-center gap-1"><AlertTriangle className="h-3 w-3"/> Alergias:</span> <span className="ml-1 font-bold text-red-700">{activePatient.triageData?.history?.allergies || "Nega"}</span></div>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-3 flex-1">
                            <div className="relative">
                                <label className="text-sm font-bold text-gray-700 flex justify-between">
                                    <span className="flex items-center gap-2"><FileText className="h-4 w-4"/> Evolução (S/O)</span>
                                    <button onClick={handleImportVitals} className="text-xs text-blue-600 hover:underline flex items-center gap-1"><ArrowDownToLine className="h-3 w-3"/> Importar Sinais</button>
                                </label>
                                <textarea ref={notesRef} className="w-full h-24 p-2 border rounded focus:ring-2 focus:ring-indigo-500" value={clinicalNotes} onChange={e => setClinicalNotes(e.target.value)} />
                            </div>
                            <div>
                                <label className="text-sm font-bold text-gray-700 flex items-center gap-2"><Scale className="h-4 w-4"/> Avaliação (A)</label>
                                <textarea className="w-full h-16 p-2 border rounded" value={assessment} onChange={e => setAssessment(e.target.value)} />
                            </div>
                            <div className="flex gap-2">
                                <div className="w-1/4"><label className="text-sm font-bold">CID</label><input className="w-full p-2 border rounded" value={cid} onChange={e => setCid(e.target.value)} /></div>
                                <div className="flex-1"><label className="text-sm font-bold">Diagnóstico (HD)</label><input className="w-full p-2 border rounded" value={diagnosis} onChange={e => setDiagnosis(e.target.value)} /></div>
                            </div>

                            <div className="mt-4 bg-white border rounded shadow-sm overflow-hidden flex-1 flex flex-col">
                                <div className="bg-gray-50 border-b flex">
                                    {[{id:"prescriptions", label:"Prescrições", icon:Pill}, {id:"receipt", label:"Receita", icon:ScrollText}, {id:"exams", label:"Exames", icon:Microscope}, {id:"referral", label:"Encaminhamento", icon:Share2}].map(tab => (
                                        <button key={tab.id} onClick={()=>setActiveTab(tab.id)} className={`flex items-center gap-2 px-4 py-2 text-sm font-bold ${activeTab === tab.id ? 'bg-white text-indigo-600 border-b-2 border-indigo-600' : 'text-gray-500'}`}><tab.icon className="h-4 w-4"/>{tab.label}</button>
                                    ))}
                                </div>
                                <div className="p-4 flex-1 bg-gray-50/30 overflow-y-auto">
                                    {activeTab === "prescriptions" && <PrescriptionList patient={activePatient} userId={currentUser.uid} onEdit={handleOpenPrescModal} />}
                                    {activeTab !== "prescriptions" && <div className="text-center text-gray-400 py-4">Módulo em desenvolvimento.</div>}
                                </div>
                            </div>
                        </div>

                        <div className="mt-4 pt-4 border-t flex justify-end gap-2">
                            <button onClick={(e) => handleCancelAttendance(activePatient, e)} className="px-4 py-2 text-red-600 border border-red-200 rounded hover:bg-red-50">Cancelar Atend.</button>
                            <button onClick={handleFinish} disabled={loading} className="px-6 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700 font-bold shadow flex items-center gap-2">
                                {loading ? <Clock className="animate-spin h-4 w-4"/> : <CheckCircle className="h-4 w-4"/>} Finalizar
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="h-full flex flex-col items-center justify-center text-gray-400 border-2 border-dashed border-gray-300 rounded bg-white">
                        <Stethoscope className="h-20 w-20 mb-4 opacity-30" />
                        <p>Selecione um paciente para iniciar.</p>
                    </div>
                )}
            </div>

            {isPrescModalOpen && activePatient && (
                <PrescriptionModal 
                    patient={activePatient}
                    userId={currentUser.uid}
                    prescriptionData={editingPrescription}
                    onClose={() => setIsPrescModalOpen(false)}
                />
            )}
        </div>
    );
}

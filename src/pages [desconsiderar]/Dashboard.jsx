
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Loader2 } from 'lucide-react';

export default function Dashboard() {
    // Agora também pegamos o estado de 'loading' do AuthContext
    const { currentUser, loading } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        // Só executa a lógica depois que a verificação inicial de autenticação terminou
        if (loading) {
            return; // Aguarda o fim do carregamento
        }

        if (currentUser) {
            // Se temos um usuário logado, verificamos se ele tem um papel
            if (currentUser.role) {
                // O usuário tem um papel, redireciona para a página correta
                switch (currentUser.role) {
                    case 'admin':
                        navigate('/settings');
                        break;
                    case 'doctor':
                        navigate('/doctor');
                        break;
                    case 'reception':
                        navigate('/reception');
                        break;
                    case 'triage':
                        navigate('/triage');
                        break;
                    default:
                        // Se o papel não for reconhecido, volta para o login
                        console.error(`Papel não reconhecido: ${currentUser.role}`);
                        navigate('/login');
                        break;
                }
            } else {
                // PROBLEMA RESOLVIDO AQUI:
                // O usuário está logado, mas não tem um papel definido no Firestore.
                // Isso é um estado inválido, então o enviamos de volta ao login.
                console.error("Usuário autenticado, mas sem papel definido. Redirecionando para login.");
                navigate('/login');
            }
        } else {
            // Se não há usuário e não está carregando, vai para o login.
            // A PrivateRoute já faz isso, mas é uma segurança extra.
            navigate('/login');
        }
    // Adicionamos 'loading' como dependência do efeito
    }, [currentUser, loading, navigate]);

    // A tela de carregamento continua a mesma, sendo exibida enquanto a lógica acima é processada
    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-100">
            <Loader2 className="animate-spin h-10 w-10 text-blue-600" />
            <p className="ml-4 text-lg">Carregando seu painel...</p>
        </div>
    );
}

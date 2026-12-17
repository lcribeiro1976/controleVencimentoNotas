import { useEffect, useState } from 'react';
import { api } from './api';
import Login from './Login';
import Painel from './Painel';
import Notas from './Notas';
import Clientes from './Clientes';

const TELAS = [
  { id: 'painel', nome: 'Painel' },
  { id: 'notas', nome: 'Notas' },
  { id: 'clientes', nome: 'Clientes' },
];

function App() {
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [tela, setTela] = useState('painel');

  useEffect(() => {
    if (!localStorage.getItem('token')) {
      setCarregando(false);
      return;
    }
    api('/api/eu')
      .then(setUsuario)
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setCarregando(false));
  }, []);

  async function sair() {
    try {
      await api('/api/logout', { method: 'POST' });
    } catch {
      // mesmo que o servidor não responda, o usuário sai da tela
    }
    localStorage.removeItem('token');
    setUsuario(null);
    setTela('painel');
  }

  if (carregando) return <main><p>Carregando...</p></main>;

  if (!usuario) {
    return (
      <main>
        <h1>Controle de Vencimento de Notas</h1>
        <Login onEntrar={setUsuario} />
      </main>
    );
  }

  return (
    <main>
      <header className="topo">
        <h1>Controle de Vencimento de Notas</h1>
        <div>
          {usuario.nome} ({usuario.perfil}) <button onClick={sair}>Sair</button>
        </div>
      </header>

      <nav className="menu">
        {TELAS.map((t) => (
          <button
            key={t.id}
            className={tela === t.id ? 'ativo' : ''}
            onClick={() => setTela(t.id)}
          >
            {t.nome}
          </button>
        ))}
      </nav>

      {tela === 'painel' && <Painel />}
      {tela === 'notas' && <Notas usuario={usuario} />}
      {tela === 'clientes' && <Clientes usuario={usuario} />}
    </main>
  );
}

export default App;
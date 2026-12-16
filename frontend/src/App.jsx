import { useEffect, useState } from 'react';
import { api } from './api';
import Login from './Login';

function App() {
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(true);

  // Ao abrir a página: se já existe um token guardado, pergunta ao servidor quem é o usuário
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
  }

  if (carregando) return <main><p>Carregando...</p></main>;

  return (
    <main>
      <header className="topo">
        <h1>Controle de Vencimento de Notas</h1>
        {usuario && (
          <div>
            {usuario.nome} ({usuario.perfil}) <button onClick={sair}>Sair</button>
          </div>
        )}
      </header>

      {usuario
        ? <p>Bem-vindo, {usuario.nome}! As telas do sistema vêm nos próximos passos.</p>
        : <Login onEntrar={setUsuario} />}
    </main>
  );
}

export default App;
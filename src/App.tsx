import { EditorLayout } from './components/EditorLayout';
import './App.css';

function App() {
  return (
    <div className="app">
      <header className="app__header">
        <h1>Document Redaction</h1>
      </header>
      <main className="app__main">
        <EditorLayout />
      </main>
    </div>
  );
}

export default App;

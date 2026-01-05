let tasks = [];
let currentTask = null;
let editor = null;

// Initialize Ace Editor
function initEditor() {
    editor = ace.edit("editor");
    editor.setTheme("ace/theme/twilight"); // Darker theme
    editor.setFontSize(16);
    editor.setShowPrintMargin(false);
}

// Router
function router(viewName) {
    document.querySelectorAll('.view').forEach(el => el.classList.add('hidden'));
    document.getElementById(`view-${viewName}`).classList.remove('hidden');
    
    if (viewName === 'home') {
        fetchTasks();
    }
}

// Fetch Tasks
async function fetchTasks() {
    try {
        const res = await fetch('/api/tasks');
        tasks = await res.json();
        renderTasks(tasks);
    } catch (err) {
        console.error('Nepavyko gauti užduočių', err);
    }
}

// Render Task List
function renderTasks(tasksToRender) {
    const list = document.getElementById('task-list');
    list.innerHTML = tasksToRender.map(task => `
        <div class="bg-gray-800 p-6 rounded-xl shadow-lg hover:shadow-2xl hover:bg-gray-750 transition duration-300 cursor-pointer border border-gray-700 group relative overflow-hidden" onclick="openTask('${task.id}')">
            <div class="absolute top-0 left-0 w-1 h-full ${task.language === 'python' ? 'bg-yellow-500' : 'bg-blue-500'}"></div>
            <div class="flex justify-between items-start mb-3">
                <h3 class="text-xl font-bold text-white group-hover:text-indigo-400 transition">${task.title}</h3>
                <span class="text-xs font-bold px-2 py-1 rounded ${task.language === 'python' ? 'bg-yellow-900 text-yellow-200 border border-yellow-700' : 'bg-blue-900 text-blue-200 border border-blue-700'} uppercase tracking-wide">${task.language}</span>
            </div>
            <p class="text-gray-400 text-sm line-clamp-3 leading-relaxed">${task.description}</p>
            <div class="mt-4 flex items-center text-gray-500 text-sm group-hover:text-gray-300 transition">
                <span>Spręsti</span>
                <svg class="w-4 h-4 ml-1 transform group-hover:translate-x-1 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 8l4 4m0 0l-4 4m4-4H3"></path></svg>
            </div>
        </div>
    `).join('');
}

// Filter Tasks
function filterTasks(lang) {
    if (lang === 'all') {
        renderTasks(tasks);
    } else {
        renderTasks(tasks.filter(t => t.language === lang));
    }
}

// Open Task
function openTask(id) {
    currentTask = tasks.find(t => t.id === id);
    if (!currentTask) return;

    document.getElementById('task-title').innerText = currentTask.title;
    document.getElementById('task-lang').innerText = currentTask.language.toUpperCase();
    document.getElementById('task-desc').innerText = currentTask.description;
    document.getElementById('output-console').innerText = 'Paspauskite "Vykdyti Kodą" norėdami pamatyti rezultatą...';
    document.getElementById('output-console').className = "bg-black text-gray-500 p-4 rounded-lg h-48 overflow-auto text-sm font-mono border border-gray-700 shadow-inner";

    router('task');

    // Configure Editor
    if (!editor) initEditor();
    const mode = currentTask.language === 'python' ? 'ace/mode/python' : 'ace/mode/c_cpp';
    editor.session.setMode(mode);
    editor.setValue(currentTask.starterCode, -1); // -1 moves cursor to start
}

// Run Code
async function runCode() {
    if (!currentTask) return;
    
    const code = editor.getValue();
    const btn = document.getElementById('run-btn');
    const outputEl = document.getElementById('output-console');
    
    btn.disabled = true;
    btn.innerHTML = '<svg class="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> Vykdoma...';
    outputEl.innerText = 'Vykdoma...';
    outputEl.className = "bg-black text-yellow-400 p-4 rounded-lg h-48 overflow-auto text-sm font-mono border border-gray-700 shadow-inner";

    try {
        const res = await fetch('/api/run', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                taskId: currentTask.id,
                language: currentTask.language,
                code: code
            })
        });
        
        const data = await res.json();
        outputEl.innerText = data.output;
        
        if (data.success) {
             outputEl.className = "bg-black text-green-400 p-4 rounded-lg h-48 overflow-auto text-sm font-mono border border-green-900 shadow-[0_0_15px_rgba(16,185,129,0.1)]";
        } else {
             outputEl.className = "bg-black text-red-400 p-4 rounded-lg h-48 overflow-auto text-sm font-mono border border-red-900 shadow-[0_0_15px_rgba(239,68,68,0.1)]";
        }

    } catch (err) {
        outputEl.innerText = 'Klaida jungiantis prie serverio.';
        outputEl.className = "bg-black text-red-500 p-4 rounded-lg h-48 overflow-auto text-sm font-mono border border-red-900";
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg> Vykdyti Kodą';
    }
}

// Add Task
async function addTask(e) {
    e.preventDefault();
    
    const title = document.getElementById('admin-title').value;
    const language = document.getElementById('admin-lang').value;
    const description = document.getElementById('admin-desc').value;
    const starterCode = document.getElementById('admin-starter').value;
    const testCode = document.getElementById('admin-test').value;

    try {
        await fetch('/api/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, language, description, starterCode, testCode })
        });
        alert('Užduotis sėkmingai pridėta!');
        e.target.reset();
        router('home');
    } catch (err) {
        alert('Nepavyko pridėti užduoties');
    }
}

// Init
window.onload = () => {
    initEditor();
    router('home');
};

const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 5000;

app.use(cors());
app.use(bodyParser.json());

const TASKS_FILE = path.join(__dirname, 'tasks.json');

// Helper to read tasks
const getTasks = () => {
    if (!fs.existsSync(TASKS_FILE)) return [];
    const data = fs.readFileSync(TASKS_FILE);
    return JSON.parse(data);
};

// Helper to save tasks
const saveTasks = (tasks) => {
    fs.writeFileSync(TASKS_FILE, JSON.stringify(tasks, null, 2));
};

// GET /tasks
app.get('/tasks', (req, res) => {
    const tasks = getTasks();
    res.json(tasks);
});

// POST /tasks (Admin)
app.post('/tasks', (req, res) => {
    const { title, language, description, starterCode, testCode } = req.body;
    const tasks = getTasks();
    const newTask = {
        id: uuidv4(),
        title,
        language,
        description,
        starterCode,
        testCode // For Python, this is appended. For C++, usually included in starterCode's main, but can be separate.
    };
    tasks.push(newTask);
    saveTasks(tasks);
    res.json(newTask);
});

// POST /run
app.post('/run', (req, res) => {
    const { language, code, taskId } = req.body;
    
    // Find task to get test code if needed (optional, depending on strategy)
    const tasks = getTasks();
    const task = tasks.find(t => t.id === taskId);

    const runId = uuidv4();
    const tempDir = path.join(__dirname, 'temp');
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir);

    if (language === 'python') {
        const fileName = path.join(tempDir, `${runId}.py`);
        // If there is specific test code to append (hidden from user), append it.
        // For the sample task 1, testCode is separate.
        let finalCode = code;
        if (task && task.testCode) {
            finalCode = code + '\n\n' + task.testCode;
        }

        fs.writeFileSync(fileName, finalCode);

        exec(`python "${fileName}"`, (error, stdout, stderr) => {
            // Cleanup
            fs.unlinkSync(fileName);
            
            if (error) {
                return res.json({ output: stderr || error.message, success: false });
            }
            res.json({ output: stdout, success: true }); // Simple success check, real check is in output
        });
    } else if (language === 'cpp') {
        const fileName = path.join(tempDir, `${runId}.cpp`);
        const exeName = path.join(tempDir, `${runId}.exe`);
        
        fs.writeFileSync(fileName, code);

        // Compile
        exec(`g++ "${fileName}" -o "${exeName}"`, (compileError, compileStdout, compileStderr) => {
            if (compileError) {
                fs.unlinkSync(fileName);
                return res.json({ output: compileStderr || compileError.message, success: false });
            }

            // Run
            exec(`"${exeName}"`, (runError, runStdout, runStderr) => {
                // Cleanup
                fs.unlinkSync(fileName);
                if (fs.existsSync(exeName)) fs.unlinkSync(exeName);

                if (runError) {
                    return res.json({ output: runStderr || runError.message, success: false });
                }
                res.json({ output: runStdout, success: true });
            });
        });
    } else {
        res.status(400).json({ error: 'Unsupported language' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});

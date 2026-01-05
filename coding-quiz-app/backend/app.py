import os
import json
import uuid
import subprocess
import sys
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS

# Determine the absolute path to the frontend folder
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(BASE_DIR, '..', 'frontend')
TASKS_FILE = os.path.join(BASE_DIR, 'tasks.json')
TEMP_DIR = os.path.join(BASE_DIR, 'temp')

app = Flask(__name__, static_folder=FRONTEND_DIR)
CORS(app)

if not os.path.exists(TEMP_DIR):
    os.makedirs(TEMP_DIR)

def get_tasks():
    if not os.path.exists(TASKS_FILE):
        return []
    try:
        with open(TASKS_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        print(f"Error reading tasks: {e}")
        return []

def save_tasks(tasks):
    try:
        with open(TASKS_FILE, 'w', encoding='utf-8') as f:
            json.dump(tasks, f, indent=2)
    except Exception as e:
        print(f"Error saving tasks: {e}")

@app.route('/')
def serve_index():
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/<path:path>')
def serve_static(path):
    return send_from_directory(app.static_folder, path)

@app.route('/api/tasks', methods=['GET'])
def list_tasks():
    return jsonify(get_tasks())

@app.route('/api/tasks', methods=['POST'])
def add_task():
    try:
        data = request.json
        tasks = get_tasks()
        new_task = {
            'id': str(uuid.uuid4()),
            'title': data.get('title'),
            'language': data.get('language'),
            'description': data.get('description'),
            'starterCode': data.get('starterCode'),
            'testCode': data.get('testCode', '')
        }
        tasks.append(new_task)
        save_tasks(tasks)
        return jsonify(new_task)
    except Exception as e:
        print(f"Error adding task: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/run', methods=['POST'])
def run_code():
    try:
        data = request.json
        language = data.get('language')
        code = data.get('code')
        task_id = data.get('taskId')
        
        print(f"Running code for task {task_id} in {language}")

        tasks = get_tasks()
        task = next((t for t in tasks if t['id'] == task_id), None)
        
        run_id = str(uuid.uuid4())
        
        if language == 'python':
            file_path = os.path.join(TEMP_DIR, f'{run_id}.py')
            
            # Append test code if available
            final_code = code
            if task and task.get('testCode'):
                final_code = code + '\n\n' + task['testCode']
                
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(final_code)
                
            try:
                # Use sys.executable to ensure we use the same python interpreter
                # Set PYTHONIOENCODING to utf-8 to avoid UnicodeEncodeError on Windows
                env = os.environ.copy()
                env['PYTHONIOENCODING'] = 'utf-8'

                result = subprocess.run(
                    [sys.executable, file_path], 
                    capture_output=True, 
                    text=True, 
                    timeout=5, 
                    encoding='utf-8',
                    errors='replace', # Handle encoding errors in output
                    env=env
                )
                output = result.stdout + result.stderr
                success = result.returncode == 0
            except subprocess.TimeoutExpired:
                output = "Execution timed out (5s limit)."
                success = False
            except Exception as e:
                print(f"Python execution error: {e}")
                output = str(e)
                success = False
            finally:
                if os.path.exists(file_path):
                    os.remove(file_path)
                    
            return jsonify({'output': output, 'success': success})

        elif language == 'cpp':
            file_path = os.path.join(TEMP_DIR, f'{run_id}.cpp')
            exe_path = os.path.join(TEMP_DIR, f'{run_id}.exe')
            
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(code)
                
            try:
                # Compile
                compile_result = subprocess.run(
                    ['g++', file_path, '-o', exe_path], 
                    capture_output=True, 
                    text=True,
                    encoding='utf-8',
                    errors='replace'
                )
                if compile_result.returncode != 0:
                    return jsonify({'output': compile_result.stderr, 'success': False})
                
                # Run
                run_result = subprocess.run(
                    [exe_path], 
                    capture_output=True, 
                    text=True, 
                    timeout=5,
                    encoding='utf-8',
                    errors='replace'
                )
                output = run_result.stdout + run_result.stderr
                success = run_result.returncode == 0
            except FileNotFoundError:
                 return jsonify({'output': "Compiler 'g++' not found. Please install MinGW or similar.", 'success': False})
            except subprocess.TimeoutExpired:
                output = "Execution timed out (5s limit)."
                success = False
            except Exception as e:
                print(f"C++ execution error: {e}")
                output = str(e)
                success = False
            finally:
                if os.path.exists(file_path):
                    os.remove(file_path)
                if os.path.exists(exe_path):
                    os.remove(exe_path)
                    
            return jsonify({'output': output, 'success': success})

        return jsonify({'error': 'Unsupported language'}), 400
        
    except Exception as e:
        print(f"Server error in /api/run: {e}")
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)

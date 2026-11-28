
document.addEventListener('DOMContentLoaded', () => {
    const API_URL = 'backend.php';

    const authSection = document.getElementById('authSection');
    const appSection = document.getElementById('appSection');
    const userBar = document.getElementById('userBar');
    const welcomeUser = document.getElementById('welcomeUser');
    const taskList = document.getElementById('taskList');
    const emptyState = document.getElementById('emptyState');
    const taskCount = document.getElementById('taskCount');
    const authMessage = document.getElementById('authMessage');
    const appMessage = document.getElementById('appMessage');

    let currentUser = null;
    let tasks = [];

    async function api(action, data = {}) {
        const options = {
            method: data.method || 'GET',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin'
        };

        if (options.method !== 'GET') {
            options.body = JSON.stringify({ action, ...data });
        } else {
            options.headers = {};
        }

        const [actionName, queryString] = action.split('&');
        const queryPart = queryString ? `&${queryString}` : '';

        const response = await fetch(
            `${API_URL}?action=${encodeURIComponent(actionName)}${queryPart}`,
            options
        );

        // التحقق من أن الاستجابة تحتوي على نص وليست فارغة لمنع خطأ JSON
        const responseText = await response.text();
        let result;
        try {
            result = responseText ? JSON.parse(responseText) : {};
        } catch (e) {
            throw new Error('Invalid server response format.');
        }

        if (!response.ok || result.status === 'error') {
            throw new Error(result.message || 'Request failed.');
        }

        return result;
    }

    function showMessage(element, message, success = false) {
        element.textContent = message;
        element.classList.toggle('success', success);
    }

    function showApp(user) {
        currentUser = user;
        authSection.classList.add('hidden');
        appSection.classList.remove('hidden');
        userBar.classList.remove('hidden');
        welcomeUser.textContent = `Signed in as ${user.username}`;
        loadTasks();
    }

    function showAuth() {
        currentUser = null;
        authSection.classList.remove('hidden');
        appSection.classList.add('hidden');
        userBar.classList.add('hidden');
        taskList.innerHTML = '';
    }

    document.getElementById('showLoginBtn').addEventListener('click', () => {
        document.getElementById('loginForm').classList.remove('hidden');
        document.getElementById('signupForm').classList.add('hidden');
        document.getElementById('showLoginBtn').classList.add('active');
        document.getElementById('showSignupBtn').classList.remove('active');
        showMessage(authMessage, '');
    });

    document.getElementById('showSignupBtn').addEventListener('click', () => {
        document.getElementById('signupForm').classList.remove('hidden');
        document.getElementById('loginForm').classList.add('hidden');
        document.getElementById('showSignupBtn').classList.add('active');
        document.getElementById('showLoginBtn').classList.remove('active');
        showMessage(authMessage, '');
    });

    document.getElementById('loginForm').addEventListener('submit', async (event) => {
        event.preventDefault();

        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;

        try {
            const result = await api('login', {
                method: 'POST',
                email,
                password
            });

            showMessage(authMessage, '');
            showApp(result.user);
        } catch (error) {
            showMessage(authMessage, error.message);
        }
    });

    document.getElementById('signupForm').addEventListener('submit', async (event) => {
        event.preventDefault();

        const username = document.getElementById('signupUsername').value.trim();
        const email = document.getElementById('signupEmail').value.trim();
        const password = document.getElementById('signupPassword').value;

        try {
            const result = await api('signup', {
                method: 'POST',
                username,
                email,
                password
            });

            document.getElementById('signupForm').reset();

            showMessage(
                authMessage,
                'Account created successfully. You are now signed in.',
                true
            );

            showApp(result.user);
        } catch (error) {
            showMessage(authMessage, error.message);
        }
    });

    document.getElementById('logoutBtn').addEventListener('click', async () => {
        try {
            await api('logout', { method: 'POST' });
            showAuth();
        } catch (error) {
            showMessage(appMessage, error.message);
        }
    });

    async function loadTasks() {
        try {
            const result = await api('tasks');
            tasks = result.tasks;
            renderTasks();
        } catch (error) {
            showMessage(appMessage, error.message);
        }
    }

    function makeButton(label, className, handler) {
        const button = document.createElement('button');

        button.type = 'button';
        button.textContent = label;
        button.className = `small-button ${className || ''}`;
        button.addEventListener('click', handler);

        return button;
    }

    function renderTasks() {
        taskList.innerHTML = '';

        taskCount.textContent = `${tasks.length} task${tasks.length === 1 ? '' : 's'}`;

        emptyState.classList.toggle('hidden', tasks.length > 0);

        tasks.forEach((task) => {
            const card = document.createElement('article');
            card.className = 'task-card';

            const main = document.createElement('div');
            main.className = 'task-main';

            const title = document.createElement('div');
            title.className = `task-title ${task.status === 'Completed' ? 'completed' : ''}`;
            title.textContent = task.title;

            const meta = document.createElement('div');
            meta.className = 'task-meta';

            meta.textContent = `Status: ${task.status} · Created by: ${task.created_by_name} · Last edited by: ${task.last_edited_by_name || 'Not Edited Yet'}`;

            main.append(title, meta);

            const actions = document.createElement('div');
            actions.className = 'task-actions';

            actions.append(
                makeButton('Details', '', () => showDetails(task.id)),

                makeButton('Edit', '', () => editTask(task)),

                makeButton(
                    task.status === 'Completed' ? 'Reopen' : 'Complete',
                    '',
                    () => {
                        updateTask(task, {
                            status: task.status === 'Completed' ? 'Pending' : 'Completed'
                        });
                    }
                ),

                makeButton('Delete', 'danger', () => deleteTask(task))
            );

            card.append(main, actions);
            taskList.appendChild(card);
        });
    }

    document.getElementById('addTaskForm').addEventListener('submit', async (event) => {
        event.preventDefault();

        const input = document.getElementById('taskInput');
        const title = input.value.trim();

        if (!title) return;

        try {
            await api('create_task', {
                method: 'POST',
                title
            });

            input.value = '';

            showMessage(appMessage, 'Task added successfully.', true);

            await loadTasks();
        } catch (error) {
            showMessage(appMessage, error.message);
        }
    });

    async function editTask(task) {
        const newTitle = prompt('Edit task title:', task.title);

        if (newTitle === null) return;

        const cleanTitle = newTitle.trim();

        if (!cleanTitle) {
            showMessage(appMessage, 'Task title cannot be empty.');
            return;
        }

        const newStatus = prompt(
            'Enter status: Pending or Completed',
            task.status
        );

        if (newStatus === null) return;

        const normalizedStatus = newStatus.trim().toLowerCase();

        if (!['pending', 'completed'].includes(normalizedStatus)) {
            showMessage(appMessage, 'Status must be Pending or Completed.');
            return;
        }

        await updateTask(task, {
            title: cleanTitle,
            status: normalizedStatus === 'completed' ? 'Completed' : 'Pending'
        });
    }

    async function updateTask(task, changes) {
        try {
            await api('update_task', {
                method: 'POST',
                task_id: task.id,
                ...changes
            });

            showMessage(appMessage, 'Task updated successfully.', true);

            await loadTasks();
        } catch (error) {
            showMessage(appMessage, error.message);
        }
    }

    async function deleteTask(task) {
        if (!confirm(`Delete "${task.title}"?`)) return;

        try {
            await api('delete_task', {
                method: 'POST',
                task_id: task.id
            });

            showMessage(appMessage, 'Task deleted.', true);

            await loadTasks();
        } catch (error) {
            showMessage(appMessage, error.message);
        }
    }

    async function showDetails(taskId) {
        const modal = document.getElementById('detailsModal');
        const content = document.getElementById('detailsContent');

        content.textContent = 'Loading...';
        modal.classList.remove('hidden');

        try {
            const result = await api(
                `details&id=${encodeURIComponent(taskId)}`
            );

            const task = result.task;

            content.innerHTML = '';

            const grid = document.createElement('div');
            grid.className = 'detail-grid';

            const values = [
                ['Task Title', task.title],
                ['Task Status', task.status],
                ['Created By', task.created_by_name],
                ['Last Edited By', task.last_edited_by_name || 'Not Edited Yet'],
                ['Creation Date', task.created_at],
                ['Last Modification Date', task.updated_at || 'Not Edited Update']
            ];

            values.forEach(([label, value]) => {
                const box = document.createElement('div');
                box.className = 'detail-box';

                const strong = document.createElement('strong');
                strong.textContent = label;

                const span = document.createElement('span');
                span.textContent = value;

                box.append(strong, span);

                grid.appendChild(box);
            });

            content.appendChild(grid);

            const historyHeading = document.createElement('h3');

            historyHeading.className = 'history-title';
            historyHeading.textContent = 'Complete Modification History';

            content.appendChild(historyHeading);

            if (!task.history || task.history.length === 0) {
                const empty = document.createElement('p');

                empty.className = 'muted';
                empty.textContent = 'No modifications have been recorded.';

                content.appendChild(empty);
            } else {
                task.history.forEach((entry) => {
                    const item = document.createElement('div');
                    item.className = 'history-entry';

                    const heading = document.createElement('strong');
                    heading.textContent = `${entry.edited_by_name} · ${entry.edited_at}`;

                    const detail = document.createElement('p');
                    detail.textContent = `${entry.field}: "${entry.old_value}" → "${entry.new_value}"`;

                    item.append(heading, detail);

                    content.appendChild(item);
                });
            }
        } catch (error) {
            content.textContent = error.message;
        }
    }

    document.getElementById('closeDetailsBtn').addEventListener('click', () => {
        document.getElementById('detailsModal').classList.add('hidden');
    });

    document.getElementById('detailsModal').addEventListener('click', (event) => {
        if (event.target.id === 'detailsModal') {
            event.currentTarget.classList.add('hidden');
        }
    });

    async function checkSession() {
        try {
            const result = await api('me');

            if (result.user) {
                showApp(result.user);
            } else {
                showAuth();
            }
        } catch (error) {
            showAuth();
        }
    }

    checkSession();
});
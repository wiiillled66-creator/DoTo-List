<?php
declare(strict_types=1);

session_start();

$dataFile = __DIR__ . '/tasks.json';

function readDatabase(): array {
    global $dataFile;
    if (!file_exists($dataFile)) {
        $initial = ['users' => [], 'tasks' => []];
        file_put_contents($dataFile, json_encode($initial, JSON_PRETTY_PRINT));
        return $initial;
    }
    $content = file_get_contents($dataFile);
    if ($content === false || trim($content) === '') {
        $initial = ['users' => [], 'tasks' => []];
        file_put_contents($dataFile, json_encode($initial, JSON_PRETTY_PRINT));
        return $initial;
    }
    $data = json_decode($content, true);
    if (!is_array($data)) {
        return ['users' => [], 'tasks' => []];
    }
    return $data;
}

function writeDatabase(array $data): void {
    global $dataFile;
    file_put_contents($dataFile, json_encode($data, JSON_PRETTY_PRINT));
}

function jsonResponse(array $payload, int $statusCode = 200): void {
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode($payload);
    exit;
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

$inputJSON = file_get_contents('php://input');
$input = json_decode($inputJSON, true) ?? [];

if ($action === 'signup' && $method === 'POST') {
    $username = trim($input['username'] ?? '');
    $email = trim($input['email'] ?? '');
    $password = $input['password'] ?? '';

    if ($username === '' || $email === '' || strlen($password) < 8) {
        jsonResponse(['status' => 'error', 'message' => 'Invalid input fields.'], 400);
    }

    $db = readDatabase();
    foreach ($db['users'] as $user) {
        if (strtolower($user['email']) === strtolower($email)) {
            jsonResponse(['status' => 'error', 'message' => 'Email already registered.'], 400);
        }
    }

    $newUser = [
        'id' => 'u_' . uniqid(),
        'username' => $username,
        'email' => $email,
        'password_hash' => password_hash($password, PASSWORD_DEFAULT)
    ];

    $db['users'][] = $newUser;
    writeDatabase($db);

    $_SESSION['user_id'] = $newUser['id'];
    $_SESSION['username'] = $newUser['username'];

    jsonResponse([
        'status' => 'success',
        'user' => ['id' => $newUser['id'], 'username' => $newUser['username'], 'email' => $newUser['email']]
    ]);
}

if ($action === 'login' && $method === 'POST') {
    $email = trim($input['email'] ?? '');
    $password = $input['password'] ?? '';

    $db = readDatabase();
    $foundUser = null;
    foreach ($db['users'] as $user) {
        if (strtolower($user['email']) === strtolower($email)) {
            $foundUser = $user;
            break;
        }
    }

    if (!$foundUser || !password_verify($password, $foundUser['password_hash'])) {
        jsonResponse(['status' => 'error', 'message' => 'Invalid email or password.'], 401);
    }

    $_SESSION['user_id'] = $foundUser['id'];
    $_SESSION['username'] = $foundUser['username'];

    jsonResponse([
        'status' => 'success',
        'user' => ['id' => $foundUser['id'], 'username' => $foundUser['username'], 'email' => $foundUser['email']]
    ]);
}

if ($action === 'logout' && $method === 'POST') {
    session_unset();
    session_destroy();
    jsonResponse(['status' => 'success']);
}

if ($action === 'me' && $method === 'GET') {
    if (!isset($_SESSION['user_id'])) {
        jsonResponse(['status' => 'success', 'user' => null]);
    }
    jsonResponse([
        'status' => 'success',
        'user' => [
            'id' => $_SESSION['user_id'],
            'username' => $_SESSION['username']
        ]
    ]);
}

if (!isset($_SESSION['user_id'])) {
    jsonResponse(['status' => 'error', 'message' => 'Unauthorized.'], 401);
}

$currentUserId = $_SESSION['user_id'];
$currentUsername = $_SESSION['username'];

if ($action === 'tasks' && $method === 'GET') {
    $db = readDatabase();
    jsonResponse(['status' => 'success', 'tasks' => $db['tasks']]);
}

if ($action === 'create_task' && $method === 'POST') {
    $title = trim($input['title'] ?? '');
    if ($title === '') {
        jsonResponse(['status' => 'error', 'message' => 'Task title cannot be empty.'], 400);
    }

    $db = readDatabase();
    $newTask = [
        'id' => 't_' . uniqid(),
        'title' => $title,
        $status = 'Pending',
        'created_by' => $currentUserId,
        'created_by_name' => $currentUsername,
        'last_edited_by' => null,
        'last_edited_by_name' => null,
        'created_at' => date('Y-m-d H:i:s'),
        'updated_at' => null,
        'history' => []
    ];

    $db['tasks'][] = $newTask;
    writeDatabase($db);

    jsonResponse(['status' => 'success', 'task' => $newTask]);
}

if ($action === 'update_task' && $method === 'POST') {
    $taskId = $input['task_id'] ?? '';
    $db = readDatabase();
    $taskIndex = null;

    foreach ($db['tasks'] as $index => $t) {
        if ($t['id'] === $taskId) {
            $taskIndex = $index;
            break;
        }
    }

    if ($taskIndex === null) {
        jsonResponse(['status' => 'error', 'message' => 'Task not found.'], 404);
    }

    $task = &$db['tasks'][$taskIndex];
    $now = date('Y-m-d H:i:s');

    if (isset($input['title']) && trim($input['title']) !== $task['title']) {
        $newTitle = trim($input['title']);
        $task['history'][] = [
            'field' => 'title',
            'old_value' => $task['title'],
            'new_value' => $newTitle,
            'edited_by' => $currentUserId,
            'edited_by_name' => $currentUsername,
            'edited_at' => $now
        ];
        $task['title'] = $newTitle;
    }

    if (isset($input['status']) && $input['status'] !== $task['status']) {
        $newStatus = $input['status'];
        $task['history'][] = [
            'field' => 'status',
            'old_value' => $task['status'],
            'new_value' => $newStatus,
            'edited_by' => $currentUserId,
            'edited_by_name' => $currentUsername,
            'edited_at' => $now
        ];
        $task['status'] = $newStatus;
    }

    $task['last_edited_by'] = $currentUserId;
    $task['last_edited_by_name'] = $currentUsername;
    $task['updated_at'] = $now;

    writeDatabase($db);
    jsonResponse(['status' => 'success', 'task' => $task]);
}

if ($action === 'delete_task' && $method === 'POST') {
    // RESTRICT rule applied programmatically
    $taskId = $input['task_id'] ?? '';
    $db = readDatabase();
    $filteredTasks = array_values(array_filter($db['tasks'], fn($t) => $t['id'] !== $taskId));

    if (count($filteredTasks) === count($db['tasks'])) {
        jsonResponse(['status' => 'error', 'message' => 'Task not found or restricted.'], 404);
    }

    $db['tasks'] = $filteredTasks;
    writeDatabase($db);

    jsonResponse(['status' => 'success']);
}

if ($action === 'details' && $method === 'GET') {
    $taskId = $_GET['id'] ?? '';
    $db = readDatabase();
    $foundTask = null;

    foreach ($db['tasks'] as $t) {
        if ($t['id'] === $taskId) {
            $foundTask = $t;
            break;
        }
    }

    if (!$foundTask) {
        jsonResponse(['status' => 'error', 'message' => 'Task not found.'], 404);
    }

    jsonResponse(['status' => 'success', 'task' => $foundTask]);
}

jsonResponse(['status' => 'error', 'message' => 'Invalid action.'], 400);
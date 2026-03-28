const app = document.getElementById('app');
const bubble = document.getElementById('bubble');
const panel = document.getElementById('panel');
const closeBtn = document.getElementById('close-btn');
const quitBtn = document.getElementById('quit-btn');
const themeBtn = document.getElementById('theme-btn');
const taskInput = document.getElementById('task-input');
const taskTimeInput = document.getElementById('task-time');
const taskPriorityInput = document.getElementById('task-priority');
const addTaskBtn = document.getElementById('add-task-btn');
const taskList = document.getElementById('task-list');

const prevDateBtn = document.getElementById('prev-date-btn');
const nextDateBtn = document.getElementById('next-date-btn');
const dateDisplay = document.getElementById('current-date-display');

let isExpanded = false;
let viewingHistory = false;

// Auto-hide State
let autoHideTimer = null;
let currentEdge = 'none';

function handleHoverState(isHovering) {
    if (isExpanded) {
        app.classList.remove('hide-left', 'hide-right');
        return;
    }

    if (isHovering) {
        clearTimeout(autoHideTimer);
        app.classList.remove('hide-left', 'hide-right');
    } else {
        if (currentEdge === 'none') return;
        autoHideTimer = setTimeout(() => {
            if (!isExpanded) {
                if (currentEdge === 'left') app.classList.add('hide-left');
                if (currentEdge === 'right') app.classList.add('hide-right');
            }
        }, 1500);
    }
}

document.addEventListener('mouseenter', () => handleHoverState(true));
document.addEventListener('mouseleave', () => handleHoverState(false));

// Theming
let currentTheme = localStorage.getItem('theme') || 'dark';
document.documentElement.setAttribute('data-theme', currentTheme);

themeBtn.addEventListener('click', () => {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);
    localStorage.setItem('theme', currentTheme);
});

// Task State
let allTasksData = {}; 
let currentDateObj = new Date();
let tasks = []; 

const Status = {
    PENDING: 'pending',
    IN_PROGRESS: 'inprogress',
    COMPLETED: 'completed'
};

const getNextStatus = (current) => {
    if (current === Status.PENDING) return Status.IN_PROGRESS;
    if (current === Status.IN_PROGRESS) return Status.COMPLETED;
    return Status.PENDING;
};

function getFormattedDateString(dateObj) {
    const offset = dateObj.getTimezoneOffset();
    const localDate = new Date(dateObj.getTime() - (offset * 60 * 1000));
    return localDate.toISOString().split('T')[0];
}

function updateDateDisplay() {
    if (viewingHistory) {
        dateDisplay.textContent = "All Records";
        prevDateBtn.style.visibility = "hidden";
        nextDateBtn.style.visibility = "hidden";
        taskInput.parentElement.style.display = "none";
        document.querySelector('.input-controls').style.display = "none";
        
        let allHistoryItems = [];
        const sortedDates = Object.keys(allTasksData).sort().reverse();
        
        for (const dateKey of sortedDates) {
            allTasksData[dateKey].forEach((t, i) => {
                allHistoryItems.push({ ...t, _date: dateKey, _origIndex: i });
            });
        }
        
        renderHistoryTasks(allHistoryItems);
        return;
    }
    
    prevDateBtn.style.visibility = "visible";
    nextDateBtn.style.visibility = "visible";
    taskInput.parentElement.style.display = "flex";
    document.querySelector('.input-controls').style.display = "flex";

    const today = new Date();
    const todayStr = getFormattedDateString(today);
    const currStr = getFormattedDateString(currentDateObj);

    const options = { month: 'short', day: 'numeric', year: 'numeric' };
    let displayStr = currentDateObj.toLocaleDateString(undefined, options);

    if (currStr === todayStr) {
        displayStr = "Today, " + displayStr;
    } else {
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        if (currStr === getFormattedDateString(tomorrow)) {
            displayStr = "Tomorrow, " + displayStr;
        } else {
            const yesterday = new Date(today);
            yesterday.setDate(yesterday.getDate() - 1);
            if (currStr === getFormattedDateString(yesterday)) {
                displayStr = "Yesterday, " + displayStr;
            }
        }
    }
    
    dateDisplay.textContent = displayStr;
    
    if (!allTasksData[currStr]) {
        allTasksData[currStr] = [];
    }
    tasks = allTasksData[currStr];
    
    renderTasks();
}

// Notifications & Reminders
function showNotification(title, message, priority = 'none') {
    const isHigh = priority === 'high';
    const notif = new Notification(title, {
        body: message,
        silent: !isHigh // only make noise for high priority
    });
    
    notif.onclick = () => togglePanel(true);
}

function checkDailySummary() {
    const todayStr = getFormattedDateString(new Date());
    const lastSummary = localStorage.getItem('lastSummaryDate');
    
    if (lastSummary !== todayStr) {
        const todayTasks = allTasksData[todayStr] || [];
        const pendingCount = todayTasks.filter(t => t.status !== Status.COMPLETED).length;
        
        if (pendingCount > 0) {
            showNotification("Daily Summary", `Good morning! You have ${pendingCount} tasks pending for today.`);
        }
        localStorage.setItem('lastSummaryDate', todayStr);
    }
}

function checkTimeReminders() {
    const todayStr = getFormattedDateString(new Date());
    const todayTasks = allTasksData[todayStr] || [];
    
    const now = new Date();
    const currentHours = String(now.getHours()).padStart(2, '0');
    const currentMins = String(now.getMinutes()).padStart(2, '0');
    const currentTimeStr = `${currentHours}:${currentMins}`;
    
    todayTasks.forEach(task => {
        if (task.status !== Status.COMPLETED && task.time === currentTimeStr && !task._notified) {
            showNotification(`Reminder: ${task.text}`, `It's ${task.time}!`, task.priority);
            task._notified = true;
        }
    });
}

setInterval(checkTimeReminders, 30000); // Check every 30s 

async function init() {
    const loadedData = await window.api.getTasks();
    if (Array.isArray(loadedData)) {
        const todayStr = getFormattedDateString(new Date());
        allTasksData = { [todayStr]: loadedData };
        await window.api.saveTasks(allTasksData);
    } else {
        allTasksData = loadedData || {};
    }

    updateDateDisplay();
    checkDailySummary();

    setTimeout(async () => {
        currentEdge = await window.api.snapToEdge();
        handleHoverState(false);
    }, 500);
}

async function saveTasks() {
    await window.api.saveTasks(allTasksData);
}

function generateTaskMetaHtml(task) {
    let metaHtml = '';
    if (task.time || task.priority && task.priority !== 'none') {
        let pColor = task.priority === 'high' ? 'var(--red)' : (task.priority === 'medium' ? 'var(--yellow)' : 'currentColor');
        metaHtml = `<div style="font-size:0.7rem; margin-top:3px; opacity:0.8; color:${pColor}">
          ${task.time ? '🕒 ' + task.time : ''} 
          ${task.priority && task.priority !== 'none' ? ' [' + task.priority.toUpperCase() + ']' : ''}
        </div>`;
    }
    return metaHtml;
}

function renderHistoryTasks(historyItems) {
    taskList.innerHTML = '';
    
    if (historyItems.length === 0) {
        taskList.innerHTML = '<div style="text-align:center; color:rgba(255,255,255,0.4); margin-top:30px; font-size:0.9rem;">No historical tasks found.</div>';
        return;
    }

    historyItems.forEach((task, viewIndex) => {
        const item = document.createElement('div');
        item.className = `task-item ${task.status === Status.COMPLETED ? 'completed' : ''}`;
        
        item.innerHTML = `
            <div class="task-content">
                <div class="status-dot status-${task.status}" data-index="${viewIndex}" title="Click to change status"></div>
                <div style="display:flex; flex-direction:column;">
                    <span style="font-size: 0.65rem; color: #a777e3; font-weight: 600;">${task._date}</span>
                    <span class="task-text">${escapeHtml(task.text)}</span>
                    ${generateTaskMetaHtml(task)}
                </div>
            </div>
            <button class="delete-btn" data-index="${viewIndex}" title="Delete Task">&times;</button>
        `;
        taskList.appendChild(item);
    });

    document.querySelectorAll('.status-dot').forEach(el => {
        el.addEventListener('click', (e) => {
            const index = e.target.getAttribute('data-index');
            const ref = historyItems[index];
            const origTask = allTasksData[ref._date][ref._origIndex];
            origTask.status = getNextStatus(origTask.status);
            saveTasks();
            updateDateDisplay(); 
        });
    });

    document.querySelectorAll('.delete-btn').forEach(el => {
        el.addEventListener('click', (e) => {
            const index = e.target.getAttribute('data-index');
            const ref = historyItems[index];
            
            const item = e.target.closest('.task-item');
            item.style.opacity = '0';
            item.style.transform = 'translateY(10px) scale(0.9)';
            
            setTimeout(() => {
                allTasksData[ref._date].splice(ref._origIndex, 1);
                saveTasks();
                updateDateDisplay(); 
            }, 200);
        });
    });
}

function renderTasks() {
    taskList.innerHTML = '';
    
    if (tasks.length === 0) {
        taskList.innerHTML = '<div style="text-align:center; color:rgba(255,255,255,0.4); margin-top:30px; font-size:0.9rem;">No tasks recorded for this date.</div>';
        return;
    }

    tasks.forEach((task, index) => {
        const item = document.createElement('div');
        item.className = `task-item ${task.status === Status.COMPLETED ? 'completed' : ''}`;
        
        item.innerHTML = `
            <div class="task-content">
                <div class="status-dot status-${task.status}" data-index="${index}" title="Click to change status"></div>
                <div style="display:flex; flex-direction:column;">
                    <span class="task-text">${escapeHtml(task.text)}</span>
                    ${generateTaskMetaHtml(task)}
                </div>
            </div>
            <button class="delete-btn" data-index="${index}" title="Delete Task">&times;</button>
        `;
        taskList.appendChild(item);
    });

    document.querySelectorAll('.status-dot').forEach(el => {
        el.addEventListener('click', (e) => {
            const index = e.target.getAttribute('data-index');
            tasks[index].status = getNextStatus(tasks[index].status);
            saveTasks();
            renderTasks();
        });
    });

    document.querySelectorAll('.delete-btn').forEach(el => {
        el.addEventListener('click', (e) => {
            const index = e.target.getAttribute('data-index');
            
            const item = e.target.closest('.task-item');
            item.style.opacity = '0';
            item.style.transform = 'translateY(10px) scale(0.9)';
            
            setTimeout(() => {
                tasks.splice(index, 1);
                saveTasks();
                renderTasks();
            }, 200);
        });
    });
}

function escapeHtml(unsafe) {
    return unsafe
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
}

function addTask() {
    const text = taskInput.value.trim();
    if (!text) return;
    
    tasks.push({ 
        text, 
        status: Status.PENDING, 
        time: taskTimeInput.value, 
        priority: taskPriorityInput.value 
    });
    
    taskInput.value = '';
    taskTimeInput.value = '';
    taskPriorityInput.value = 'none';
    saveTasks();
    renderTasks();
    
    setTimeout(() => {
        taskList.scrollTop = taskList.scrollHeight;
    }, 50);
}

addTaskBtn.addEventListener('click', addTask);
taskInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addTask();
});

prevDateBtn.addEventListener('click', () => {
    currentDateObj.setDate(currentDateObj.getDate() - 1);
    updateDateDisplay();
});

nextDateBtn.addEventListener('click', () => {
    currentDateObj.setDate(currentDateObj.getDate() + 1);
    updateDateDisplay();
});

dateDisplay.addEventListener('click', () => {
    viewingHistory = !viewingHistory;
    if (!viewingHistory) currentDateObj = new Date();
    updateDateDisplay();
});
dateDisplay.style.cursor = "pointer";
dateDisplay.title = "Click to toggle View All Records";

quitBtn.addEventListener('click', () => {
    window.api.quitApp();
});

function togglePanel(forceExpand) {
    if (typeof forceExpand !== 'undefined') {
        isExpanded = forceExpand;
    } else {
        isExpanded = !isExpanded;
    }

    if (isExpanded) {
        handleHoverState(true);
        app.classList.remove('collapsed');
        panel.classList.remove('hidden');
        window.api.resizeWindow(true);
        setTimeout(() => taskInput.focus(), 150);
    } else {
        panel.classList.add('hidden');
        app.classList.add('collapsed');
        setTimeout(() => {
            window.api.resizeWindow(false);
            handleHoverState(false);
        }, 300);
    }
}

closeBtn.addEventListener('click', () => {
    togglePanel(false);
});

if (window.api.onExternalExpand) {
    window.api.onExternalExpand(() => {
        togglePanel(!isExpanded);
    });
}

function makeDraggable(element) {
    let isDragging = false;
    let hasDragged = false;
    let offset = { x: 0, y: 0 };

    element.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || e.target.closest('button') || e.target.closest('select') || e.target.tagName === 'INPUT') return;
        isDragging = true;
        hasDragged = false;
        offset.x = e.clientX;
        offset.y = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
        if (isDragging) {
            if (!hasDragged && (Math.abs(e.clientX - offset.x) > 3 || Math.abs(e.clientY - offset.y) > 3)) {
                hasDragged = true;
            }
            if (hasDragged) {
                window.api.moveWindow(e.screenX - offset.x, e.screenY - offset.y);
            }
        }
    });

    window.addEventListener('mouseup', async (e) => {
        if (isDragging) {
            isDragging = false;
            if (hasDragged && !isExpanded) {
                currentEdge = await window.api.snapToEdge();
                handleHoverState(false);
            }
            if (!hasDragged && element === bubble) {
                togglePanel(true);
            }
        }
    });
}

makeDraggable(bubble);
makeDraggable(document.querySelector('.header'));

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isExpanded) {
        togglePanel(false);
    }
});

init();

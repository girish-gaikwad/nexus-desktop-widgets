import { clockDefinition } from './clock/index.js';
import { calendarDefinition } from './calendar/index.js';
import { pomodoroDefinition } from './pomodoro/index.js';
import { todoDefinition } from './todo/index.js';
import { systemHudDefinition } from './system-hud/index.js';
import { nvidiaMonitorDefinition } from './nvidia-monitor/index.js';
import { terminalMonitorDefinition } from './terminal-monitor/index.js';
import { musicDefinition } from './music/index.js';
import { weatherDefinition } from './weather/index.js';
import { ambientDefinition } from './ambient/index.js';
import { quickNotesDefinition } from './quick-notes/index.js';
import { appLauncherDefinition } from './app-launcher/index.js';
import { folderLauncherDefinition } from './folder-launcher/index.js';
import { githubActivityDefinition } from './github-activity/index.js';
import { clipboardDefinition } from './clipboard/index.js';

export const ALL_WIDGET_DEFINITIONS = [
    clockDefinition,
    calendarDefinition,
    pomodoroDefinition,
    todoDefinition,
    systemHudDefinition,
    nvidiaMonitorDefinition,
    terminalMonitorDefinition,
    musicDefinition,
    weatherDefinition,
    ambientDefinition,
    quickNotesDefinition,
    appLauncherDefinition,
    folderLauncherDefinition,
    githubActivityDefinition,
    clipboardDefinition,
];

export function registerAllWidgets(registry) {
    for (const def of ALL_WIDGET_DEFINITIONS) {
        registry.register(def);
    }
}

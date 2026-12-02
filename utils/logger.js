const PREFIX = '[NexusWidgets]';

let _debugEnabled = false;

export function setDebugLogging(enabled) {
    _debugEnabled = Boolean(enabled);
}

export function logInfo(scope, ...args) {
    console.log(`${PREFIX}[${scope}]`, ...args);
}

export function logDebug(scope, ...args) {
    if (_debugEnabled) {
        console.log(`${PREFIX}[${scope}:debug]`, ...args);
    }
}

export function logWarn(scope, ...args) {
    console.warn(`${PREFIX}[${scope}]`, ...args);
}

export function logError(scope, ...args) {
    console.error(`${PREFIX}[${scope}]`, ...args);
}

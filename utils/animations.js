import Clutter from 'gi://Clutter';

export function easeActor(actor, props, { duration = 180, mode = Clutter.AnimationMode.EASE_OUT_QUAD, reducedMotion = false, onComplete = null } = {}) {
    if (!actor || typeof actor.ease !== 'function') return;
    if (reducedMotion || duration <= 0) {
        for (const [k, v] of Object.entries(props)) {
            actor[k] = v;
        }
        if (onComplete) onComplete();
        return;
    }
    actor.ease({
        ...props,
        duration,
        mode,
        onComplete: () => {
            if (onComplete) onComplete();
        },
    });
}

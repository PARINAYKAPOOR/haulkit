// Lets the Papers page hand a picked file to the Upload page, which runs the normal read-and-confirm flow.
let pending: File | null = null;
export const setPendingFile = (f: File) => { pending = f; };
export const takePendingFile = () => { const f = pending; pending = null; return f; };

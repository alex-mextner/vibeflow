import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface HotkeysDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// Detect platform
const isMac = typeof navigator !== "undefined" && navigator.platform.toUpperCase().indexOf("MAC") >= 0;
const modKey = isMac ? "⌘" : "Ctrl";

const getHotkeyGroups = () => [
  {
    title: "Navigation & View",
    shortcuts: [
      { keys: ["Shift", "0"], description: "Reset zoom to 100%" },
      { keys: ["0"], description: "Pan mode" },
      { keys: ["1"], description: "Select mode" },
      { keys: ["Esc"], description: "Cancel drag/connection" },
    ],
  },
  {
    title: "Editing",
    condition: "When NodeEditor closed",
    shortcuts: [
      { keys: [modKey, "Z"], description: "Undo" },
      { keys: [modKey, "Shift", "Z"], description: "Redo" },
      { keys: [modKey, "C"], description: "Copy selected nodes" },
      { keys: [modKey, "X"], description: "Cut selected nodes" },
      { keys: [modKey, "V"], description: "Paste nodes" },
      { keys: [modKey, "A"], description: "Select all nodes" },
      { keys: [modKey, "D"], description: "Duplicate selected nodes" },
      { keys: [modKey, "S"], description: "Save workflow" },
    ],
  },
  {
    title: "Nodes & Elements",
    shortcuts: [
      { keys: ["A"], description: "Add node (open palette)" },
      { keys: ["S"], description: "Create sticky note" },
      { keys: ["⌫"], description: "Delete selected (with confirmation)" },
      { keys: [modKey, "⌫"], description: "Delete selected instantly" },
    ],
  },
  {
    title: "Drawing Tools",
    shortcuts: [
      { keys: ["P"], description: "Toggle pen tool" },
      { keys: ["E"], description: "Toggle eraser tool" },
      { keys: ["C"], description: "Color picker" },
    ],
  },
];

export function HotkeysDialog({ open, onOpenChange }: HotkeysDialogProps) {
  const hotkeyGroups = getHotkeyGroups();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <DialogDescription>
            Complete list of available keyboard shortcuts. Some shortcuts only work in specific contexts.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 mt-4">
          {hotkeyGroups.map((group) => (
            <div key={group.title}>
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-sm font-semibold">{group.title}</h3>
                {group.condition && (
                  <span className="text-xs italic text-muted-foreground">({group.condition})</span>
                )}
              </div>
              <div className="space-y-2">
                {group.shortcuts.map((shortcut) => (
                  <div key={shortcut.keys.join("+") + shortcut.description} className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-1">
                      {shortcut.keys.map((key) => (
                        <span key={key} className="inline-flex items-center">
                          <kbd className="px-2 py-1 text-xs font-semibold text-foreground bg-muted border border-border rounded">
                            {key}
                          </kbd>
                          {key !== shortcut.keys[shortcut.keys.length - 1] && (
                            <span className="mx-1 text-muted-foreground">+</span>
                          )}
                        </span>
                      ))}
                    </div>
                    <div className="flex-1 text-sm text-muted-foreground text-right">
                      {shortcut.description}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

import { useState } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface ExtractToSubflowDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (name: string) => void;
  defaultName?: string;
  validationError?: string | null;
}

export function ExtractToSubflowDialog({
  open,
  onOpenChange,
  onConfirm,
  defaultName = 'New Subflow',
  validationError,
}: ExtractToSubflowDialogProps) {
  const [subflowName, setSubflowName] = useState(defaultName);

  const handleConfirm = () => {
    if (subflowName.trim()) {
      onConfirm(subflowName.trim());
    }
  };

  // Enter to confirm
  useHotkeys(
    'enter',
    (e) => {
      e.preventDefault();
      if (open && !validationError) {
        handleConfirm();
      }
    },
    { enableOnFormTags: true },
    [open, subflowName, validationError]
  );

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Extract to Subflow</AlertDialogTitle>
          <AlertDialogDescription>
            {validationError ? (
              <span className="text-destructive font-medium">{validationError}</span>
            ) : (
              'Give your subflow a name. Selected nodes will be moved into a new workflow.'
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {!validationError && (
          <div className="space-y-2 py-4">
            <Label htmlFor="subflow-name">Subflow Name</Label>
            <Input
              id="subflow-name"
              value={subflowName}
              onChange={(e) => setSubflowName(e.target.value)}
              placeholder="Enter subflow name..."
              autoFocus
            />
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          {!validationError && (
            <AlertDialogAction onClick={handleConfirm} disabled={!subflowName.trim()}>
              Extract
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

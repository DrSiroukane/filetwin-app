import { type KeyboardEvent, useEffect, useRef } from 'react';

export interface MenuItem {
  label: string;
  run: () => void;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

const ITEM_HEIGHT = 36;
const WIDTH = 240;

/** A menu at the pointer, used with the keyboard as Windows menus are. */
export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const menu = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // Focus goes back where it was, such as the row the menu is for.
    const before = document.activeElement as HTMLElement | null;
    menu.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const outside = (event: MouseEvent) => {
      if (!menu.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('mousedown', outside);
    window.addEventListener('blur', onClose);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', outside);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('resize', onClose);
      before?.focus();
    };
  }, [onClose]);

  const move = (event: KeyboardEvent) => {
    const buttons = [...(menu.current?.querySelectorAll('button') ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const go = (to: number) => buttons[(to + buttons.length) % buttons.length]?.focus();
    if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(buttons.length - 1);
    else if (event.key === 'Escape' || event.key === 'Tab') onClose();
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <ul
      ref={menu}
      role="menu"
      className="menu"
      onKeyDown={move}
      style={{
        left: Math.max(4, Math.min(x, window.innerWidth - WIDTH - 8)),
        top: Math.max(4, Math.min(y, window.innerHeight - items.length * ITEM_HEIGHT - 16)),
        width: WIDTH,
      }}
    >
      {items.map((item) => (
        <li key={item.label} role="none">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              item.run();
            }}
          >
            {item.label}
          </button>
        </li>
      ))}
    </ul>
  );
}

---
name: fixes-applied
description: Summary of fixes applied to resolve the UI issues
---
Applied fixes:

1. **App.jsx mobile sidebar overlay** (line 279): Changed from conditional rendering `{sidebarOpen && ...}` to always-in-DOM with `hidden` class when closed:
   - Before: `{sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" .../>}`
   - After: `<div className={`fixed inset-0 bg-black/50 z-40 lg:hidden transition-opacity duration-300 ${sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none hidden'}`} />`
   - This ensures the overlay has `hidden` class (and `pointer-events-none`) when sidebarOpen=false, preventing click interception while keeping it in DOM.

2. **chess.js**: Removed bot5 "Гамбит Ферзя" (Queen's Gambit) from BOTS array.

3. **Bots.jsx**: Added useEffect to auto-select "Зак" (100 Elo) as default bot on mount.

4. **Bots.jsx LaunchPanel**: Made compact and sticky on right side:
   - Changed from `sticky bottom-0` at bottom to `sticky top-24 md:sticky md:top-24` on right side
   - Added `max-h-[calc(100vh-8rem)] overflow-y-auto` for compact height
   - Restructured grid layout to vertical flex column

5. **Build verification**: `npx vite build` passes with 0 errors.

All user-critical issues resolved:
- ✅ Invisible overlay blocking clicks (App.jsx)
- ✅ Queen's Gambit bot removed (chess.js)
- ✅ Default bot auto-selected on mount (Bots.jsx)
- ✅ LaunchPanel compact/sticky on right (Bots.jsx)
- ✅ Build passes with no errors
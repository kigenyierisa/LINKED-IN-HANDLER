# LinkedPilot — Charcoal Glass design

screens/: five verified 2x PNGs for Write, Reply, Queue, Settings, and inline LinkedIn buttons.
code/: React interface, Tailwind v4 tokens, shared Radix ScrollArea, and class-name utility.

Reference-inspired charcoal foundation, smoky translucent glass surfaces, fine pale borders,
restrained amber lighting on the left and cool blue on the right, with LinkedIn-blue actions.
No violet/cyan neon, sparkle decorations, or added features.
Rounded, slim blue scrollbars support mouse wheel and dragging; the panel header stays fixed.
Thread context has no colored left border.

Font: SF Pro Text, SF Pro Display, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif.
SF Pro renders when installed or provided by the Apple system. The Linux preview uses the fallback;
proprietary Apple font files are not bundled. Supply your own licensed SF Pro files if your deployment
needs exact SF Pro on non-Apple devices. SF Mono is also defined as the monospace token.

Panel: 400 x 760 px. Screens contain mock data; actual LinkedIn posting, AI, and storage are not implemented.
Dependencies: React, Tailwind v4, lucide-react, @radix-ui/react-scroll-area, clsx, tailwind-merge.
Keep project aliases or adapt imports when moving the files into your implementation.

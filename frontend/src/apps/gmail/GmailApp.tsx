import { useMemo, useState, type FormEvent } from "react";
import {
  Archive,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  Inbox,
  MailPlus,
  Menu,
  MoreHorizontal,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Star,
  Trash2,
  X,
} from "lucide-react";
import "./gmail.css";

type Folder = "Inbox" | "Starred" | "Snoozed" | "Sent" | "Drafts" | "Archive" | "Trash";
type Category = "Primary" | "Updates" | "Promotions";

interface Message {
  id: number;
  sender: string;
  address: string;
  subject: string;
  preview: string;
  body: string;
  date: string;
  category: Category;
  folder: Folder;
  unread: boolean;
  starred: boolean;
  initials: string;
  avatar: string;
}

const initialMessages: Message[] = [
  {
    id: 1, sender: "Maya Chen", address: "maya@northstar.design", subject: "A few thoughts on the launch",
    preview: "The new direction is looking great. I left a couple of notes on the final screens…",
    body: "The new direction is looking great. I left a couple of notes on the final screens — mostly small things around the handoff. The rest feels ready to share with the team.\n\nThanks for all the thoughtful work on this.",
    date: "10:42 AM", category: "Primary", folder: "Inbox", unread: true, starred: true, initials: "MC", avatar: "lilac",
  },
  {
    id: 2, sender: "Studio Fieldwork", address: "hello@fieldwork.studio", subject: "Your project files are ready",
    preview: "Everything from yesterday is in the shared folder. The revised deck and the original…",
    body: "Everything from yesterday is in the shared folder. The revised deck and the original assets are both included. Let us know if you need anything else before the review.",
    date: "9:18 AM", category: "Primary", folder: "Inbox", unread: true, starred: false, initials: "SF", avatar: "peach",
  },
  {
    id: 3, sender: "Noah Williams", address: "noah.w@hey.com", subject: "Re: Saturday plans",
    preview: "That little place by the water sounds perfect. I can meet you there around six…",
    body: "That little place by the water sounds perfect. I can meet you there around six if that works? Looking forward to it.",
    date: "Yesterday", category: "Primary", folder: "Inbox", unread: false, starred: false, initials: "NW", avatar: "mint",
  },
  {
    id: 4, sender: "Linear", address: "updates@linear.app", subject: "Your weekly product digest",
    preview: "A quick look at what shipped this week, what is in progress, and what your team…",
    body: "A quick look at what shipped this week, what is in progress, and what your team is focusing on next. Open your workspace to see the full update.",
    date: "Yesterday", category: "Updates", folder: "Inbox", unread: false, starred: false, initials: "L", avatar: "ink",
  },
  {
    id: 5, sender: "Ari Patel", address: "ari@smallhours.co", subject: "The photos from the weekend",
    preview: "Finally got around to picking my favorites. There are a few in here that I think…",
    body: "Finally got around to picking my favorites. There are a few in here that I think you will really like. Hope your week is off to a good start!",
    date: "Tue", category: "Primary", folder: "Inbox", unread: false, starred: true, initials: "AP", avatar: "butter",
  },
  {
    id: 6, sender: "Notion", address: "team@notion.so", subject: "Your workspace, all caught up",
    preview: "You have 3 updates from your team this week. Catch up on the pages and projects…",
    body: "You have 3 updates from your team this week. Catch up on the pages and projects you follow whenever you are ready.",
    date: "Tue", category: "Updates", folder: "Inbox", unread: false, starred: false, initials: "N", avatar: "slate",
  },
  {
    id: 7, sender: "Sunday Supply", address: "notes@sundaysupply.com", subject: "A little something for your everyday",
    preview: "Meet the pieces we keep reaching for. Thoughtful things, made to last, and a small…",
    body: "Meet the pieces we keep reaching for. Thoughtful things, made to last, and a small thank-you inside.",
    date: "Mon", category: "Promotions", folder: "Inbox", unread: false, starred: false, initials: "S", avatar: "peach",
  },
  {
    id: 8, sender: "Elena Rossi", address: "elena@studio-rosso.it", subject: "Could you take a look at this?",
    preview: "I have a first pass ready and would love your honest take before I send it to…",
    body: "I have a first pass ready and would love your honest take before I send it to the wider group. No rush — whenever you have a minute.",
    date: "Mon", category: "Primary", folder: "Inbox", unread: false, starred: false, initials: "ER", avatar: "rose",
  },
  {
    id: 9, sender: "The Daily Edit", address: "editor@dailyedit.news", subject: "Monday, in a few good reads",
    preview: "The stories worth a little of your time today, hand-picked by our editors.",
    body: "The stories worth a little of your time today, hand-picked by our editors. Here's to a curious week.",
    date: "Sun", category: "Promotions", folder: "Inbox", unread: false, starred: false, initials: "D", avatar: "mint",
  },
];

const folders: { name: Folder; icon: typeof Inbox }[] = [
  { name: "Inbox", icon: Inbox },
  { name: "Starred", icon: Star },
  { name: "Snoozed", icon: Clock3 },
  { name: "Sent", icon: Send },
  { name: "Drafts", icon: FileText },
  { name: "Archive", icon: Archive },
  { name: "Trash", icon: Trash2 },
];

const categories: Category[] = ["Primary", "Updates", "Promotions"];

export function GmailApp({ windowId }: { windowId: string }) {
  const [messages, setMessages] = useState(initialMessages);
  const [folder, setFolder] = useState<Folder>("Inbox");
  const [category, setCategory] = useState<Category>("Primary");
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [openedMessage, setOpenedMessage] = useState<Message | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  const unreadCount = messages.filter((message) => message.folder === "Inbox" && message.unread).length;
  const visibleMessages = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return messages.filter((message) => {
      if (folder === "Starred" && (!message.starred || message.folder === "Trash")) return false;
      if (folder !== "Starred" && message.folder !== folder) return false;
      if (folder === "Inbox" && message.category !== category) return false;
      return !normalizedQuery || `${message.sender} ${message.address} ${message.subject} ${message.preview}`.toLowerCase().includes(normalizedQuery);
    });
  }, [category, folder, messages, query]);

  function changeFolder(nextFolder: Folder) {
    setFolder(nextFolder);
    setSelectedIds([]);
    setOpenedMessage(null);
    setSidebarOpen(false);
  }

  function toggleSelected(id: number) {
    setSelectedIds((current) => current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id]);
  }

  function toggleStar(id: number) {
    setMessages((current) => current.map((message) => message.id === id ? { ...message, starred: !message.starred } : message));
  }

  function openMessage(message: Message) {
    setOpenedMessage(message);
    setMessages((current) => current.map((item) => item.id === message.id ? { ...item, unread: false } : item));
  }

  function moveSelected(destination: "Archive" | "Trash") {
    if (folder === "Trash" && destination === "Trash") {
      setMessages((current) => current.filter((message) => !selectedIds.includes(message.id)));
    } else {
      setMessages((current) => current.map((message) => selectedIds.includes(message.id) ? { ...message, folder: destination } : message));
    }
    setSelectedIds([]);
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!recipient.trim() || !subject.trim()) return;
    const newMessage: Message = {
      id: Date.now(),
      sender: "You",
      address: recipient,
      subject,
      preview: body || `Sent to ${recipient}`,
      body: body || `Sent to ${recipient}`,
      date: "Just now",
      category: "Primary",
      folder: "Sent",
      unread: false,
      starred: false,
      initials: "Y",
      avatar: "blue",
    };
    setMessages((current) => [newMessage, ...current]);
    setFolder("Sent");
    setOpenedMessage(null);
    setComposeOpen(false);
    setRecipient("");
    setSubject("");
    setBody("");
  }

  function startReply(message: Message, forward = false) {
    setRecipient(message.address);
    setSubject(`${forward ? "Fwd" : "Re"}: ${message.subject}`);
    setComposeOpen(true);
  }

  return (
    <div className="gmail-app" data-window-id={windowId}>
      <header className="gmail-topbar">
        <button className="gmail-icon-button gmail-menu-button" onClick={() => setSidebarOpen((open) => !open)} aria-label="Toggle mail folders">
          <Menu size={18} />
        </button>
        <div className="gmail-brand"><span className="gmail-brand-mark"><MailPlus size={17} /></span><span>Northstar<span className="gmail-brand-light"> Mail</span></span></div>
        <label className="gmail-search">
          <Search size={17} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search mail" aria-label="Search mail" />
          {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={15} /></button>}
        </label>
        <div className="gmail-top-actions">
          <span className="gmail-demo-badge"><i />Demo data</span>
          <button className="gmail-icon-button" aria-label="Settings"><Settings2 size={17} /></button>
          <button className="gmail-profile" aria-label="Account">J</button>
        </div>
      </header>

      {sidebarOpen && <button className="gmail-sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-label="Close mail folders" />}
      <div className="gmail-body">
        <aside className={`gmail-sidebar ${sidebarOpen ? "is-open" : ""}`}>
          <button className="gmail-compose-button" onClick={() => setComposeOpen(true)}><MailPlus size={17} />Compose</button>
          <nav className="gmail-folder-list" aria-label="Mail folders">
            {folders.map(({ name, icon: Icon }) => (
              <button key={name} className={`gmail-folder ${folder === name ? "is-active" : ""}`} onClick={() => changeFolder(name)}>
                <Icon size={16} strokeWidth={1.8} /><span>{name}</span>
                {name === "Inbox" && unreadCount > 0 && <span className="gmail-unread-count">{unreadCount}</span>}
              </button>
            ))}
          </nav>
          <div className="gmail-label-heading"><span>Labels</span><button aria-label="Add label">+</button></div>
          <button className="gmail-label-item"><i className="gmail-label-dot dot-work" />Work</button>
          <button className="gmail-label-item"><i className="gmail-label-dot dot-personal" />Personal</button>
          <div className="gmail-sidebar-note"><span>Storage</span><strong>2.4 GB of 15 GB</strong><i><b /></i></div>
        </aside>

        <main className="gmail-content">
          <div className="gmail-content-heading">
            <div><p>MAILBOX</p><h1>{openedMessage ? "Message" : folder}</h1></div>
            <span className="gmail-demo-status"><i /> Local demo</span>
          </div>

          {openedMessage ? (
            <section className="gmail-message-view">
              <div className="gmail-toolbar">
                <button className="gmail-icon-button" onClick={() => setOpenedMessage(null)} aria-label="Back to messages"><ArrowLeft size={17} /></button>
                <span className="gmail-toolbar-spacer" />
                <button className="gmail-icon-button" onClick={() => { setMessages((current) => current.map((message) => message.id === openedMessage.id ? { ...message, folder: "Archive" } : message)); setOpenedMessage(null); }} aria-label="Archive message"><Archive size={16} /></button>
                <button className="gmail-icon-button" onClick={() => { setMessages((current) => current.map((message) => message.id === openedMessage.id ? { ...message, folder: "Trash" } : message)); setOpenedMessage(null); }} aria-label="Delete message"><Trash2 size={16} /></button>
                <button className="gmail-icon-button" aria-label="More message actions"><MoreHorizontal size={17} /></button>
              </div>
              <article className="gmail-message">
                <div className="gmail-subject-line"><h2>{openedMessage.subject}</h2><span>{openedMessage.category}</span></div>
                <div className="gmail-sender-line">
                  <span className={`gmail-avatar ${openedMessage.avatar}`}>{openedMessage.initials}</span>
                  <div><strong>{openedMessage.sender}</strong><small>{openedMessage.address}</small></div>
                  <time>{openedMessage.date}</time>
                </div>
                <p className="gmail-message-body">{openedMessage.body}</p>
                <div className="gmail-reply-actions">
                  <button onClick={() => startReply(openedMessage)}>Reply</button>
                  <button onClick={() => startReply(openedMessage, true)}>Forward</button>
                </div>
              </article>
            </section>
          ) : (
            <section className="gmail-inbox">
              <div className="gmail-toolbar">
                <label className="gmail-checkbox"><input type="checkbox" checked={visibleMessages.length > 0 && selectedIds.length === visibleMessages.length} onChange={() => setSelectedIds(selectedIds.length === visibleMessages.length ? [] : visibleMessages.map((message) => message.id))} aria-label="Select all messages" /><span /></label>
                {selectedIds.length ? (
                  <>
                    <button className="gmail-icon-button" onClick={() => moveSelected("Archive")} aria-label="Archive selected"><Archive size={16} /></button>
                    <button className="gmail-icon-button" onClick={() => moveSelected("Trash")} aria-label="Delete selected"><Trash2 size={16} /></button>
                    <span className="gmail-selected-count">{selectedIds.length} selected</span>
                  </>
                ) : (
                  <>
                    <button className="gmail-icon-button" onClick={() => { setMessages(initialMessages); setSelectedIds([]); }} aria-label="Reset demo mailbox"><RefreshCw size={15} /></button>
                    <button className="gmail-icon-button" aria-label="More inbox actions"><MoreHorizontal size={17} /></button>
                  </>
                )}
                <span className="gmail-toolbar-spacer" />
                <span className="gmail-message-count">{visibleMessages.length ? `1–${visibleMessages.length} of ${visibleMessages.length}` : "0 messages"}</span>
                <button className="gmail-icon-button gmail-page-button" aria-label="Previous page"><ChevronLeft size={16} /></button>
                <button className="gmail-icon-button gmail-page-button" aria-label="Next page"><ChevronRight size={16} /></button>
              </div>

              {folder === "Inbox" && <div className="gmail-categories" role="tablist" aria-label="Inbox categories">
                {categories.map((item) => <button key={item} role="tab" aria-selected={category === item} className={`gmail-category gmail-category-${item.toLowerCase()} ${category === item ? "is-selected" : ""}`} onClick={() => setCategory(item)}>
                  <span className="gmail-category-icon">{item === "Primary" ? <Inbox size={15} /> : item === "Updates" ? <ChevronDown size={15} /> : <Star size={15} />}</span>
                  <span><strong>{item}</strong><small>{item === "Primary" ? "Personal and important" : item === "Updates" ? "Receipts and notifications" : "Offers and newsletters"}</small></span>
                </button>)}
              </div>}

              <div className="gmail-message-list">
                {visibleMessages.map((message) => (
                  <div key={message.id} className={`gmail-row ${message.unread ? "is-unread" : ""} ${selectedIds.includes(message.id) ? "is-checked" : ""}`}>
                    <label className="gmail-checkbox"><input type="checkbox" checked={selectedIds.includes(message.id)} onChange={() => toggleSelected(message.id)} aria-label={`Select message from ${message.sender}`} /><span /></label>
                    <button className={`gmail-star ${message.starred ? "is-starred" : ""}`} onClick={() => toggleStar(message.id)} aria-label={message.starred ? "Remove star" : "Star message"}><Star size={16} /></button>
                    <button className="gmail-row-open" onClick={() => openMessage(message)} aria-label={`Open ${message.subject} from ${message.sender}`}>
                      <span className="gmail-row-sender">{message.sender}</span>
                      <span className="gmail-row-summary"><strong>{message.subject}</strong><span> — {message.preview}</span></span>
                    </button>
                    <time className="gmail-row-date">{message.date}</time>
                  </div>
                ))}
                {visibleMessages.length === 0 && <div className="gmail-empty"><Inbox size={25} /><strong>No messages here</strong><span>Try another folder or search.</span></div>}
              </div>
              <footer className="gmail-list-footer">You’re all caught up <span>✦</span></footer>
            </section>
          )}
        </main>
      </div>

      {composeOpen && <div className="gmail-compose-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setComposeOpen(false); }}>
        <form className="gmail-compose" onSubmit={sendMessage} aria-label="Compose message">
          <div className="gmail-compose-title"><strong>New message</strong><button type="button" onClick={() => setComposeOpen(false)} aria-label="Close compose"><X size={16} /></button></div>
          <label><span>To</span><input value={recipient} onChange={(event) => setRecipient(event.target.value)} type="email" required autoFocus placeholder="name@example.com" /></label>
          <label><span>Subject</span><input value={subject} onChange={(event) => setSubject(event.target.value)} required placeholder="Add a subject" /></label>
          <textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder="Write a message…" aria-label="Message body" />
          <div className="gmail-compose-footer"><button type="submit">Send <Send size={14} /></button><span>Saved in this demo only</span><button type="button" className="gmail-discard" onClick={() => setComposeOpen(false)} aria-label="Discard message"><Trash2 size={16} /></button></div>
        </form>
      </div>}
    </div>
  );
}

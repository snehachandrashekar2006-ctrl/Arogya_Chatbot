from typing import List, Dict

class ConversationMemory:
    def __init__(self, max_messages: int = 10):
        self.max_messages = max_messages
        # maps session_id to list of dicts {"role": "user"/"assistant", "content": "..."}
        self.sessions: Dict[str, List[Dict[str, str]]] = {}
        
    def add_message(self, session_id: str, role: str, content: str):
        if session_id not in self.sessions:
            self.sessions[session_id] = []
        self.sessions[session_id].append({"role": role, "content": content})
        
        # Keep only the last `max_messages` messages total
        if len(self.sessions[session_id]) > self.max_messages:
            self.sessions[session_id] = self.sessions[session_id][-self.max_messages:]
            
    def get_history(self, session_id: str) -> str:
        if session_id not in self.sessions:
            return "No previous conversation history."
            
        history_lines = []
        for msg in self.sessions[session_id]:
            role = "User" if msg["role"] == "user" else "Assistant"
            history_lines.append(f"{role}: {msg['content']}")
        return "\n".join(history_lines)
        
    def clear(self, session_id: str):
        if session_id in self.sessions:
            del self.sessions[session_id]

# Singleton instance
memory = ConversationMemory()

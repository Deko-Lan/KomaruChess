import { useState, useEffect } from 'react'
import { Search, UserPlus, X, User, Shield, MessageSquare, Plus } from 'lucide-react'

export default function FriendsView({ user, onNavigate }) {
  const [friends, setFriends] = useState([])
  const [requests, setRequests] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [loading, setLoading] = useState(false)

  // In a real app, these would come from AuthContext or a dedicated hook
  // We will simulate fetching for now based on existing API service structure
  useEffect(() => {
    // fetchData()
  }, [])

  const handleSearch = (e) => {
    e.preventDefault()
    // Implement search logic using API
  }

  return (
    <div className="flex flex-col h-full w-full max-w-4xl mx-auto px-4 py-6 gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-komaru-text flex items-center gap-3">
          <UserPlus className="w-7 h-7 text-komaru-accent" />
          Friends
        </h1>
      </div>

      {/* Friend Search */}
      <div className="card p-4">
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search players by username..."
            className="flex-1 px-4 py-2 bg-komaru-bg border border-komaru-border rounded-lg text-komaru-text focus:outline-none focus:border-komaru-accent"
          />
          <button type="submit" className="btn-primary flex items-center gap-2">
            <Search className="w-4 h-4" />
            Search
          </button>
        </form>
      </div>

      {/* Friend Requests Panel */}
      {requests.length > 0 && (
        <div className="card p-4">
          <h2 className="text-lg font-bold text-komaru-text mb-4">Friend Requests</h2>
          <div className="space-y-2">
            {requests.map(req => (
              <div key={req.id} className="flex items-center justify-between p-3 bg-komaru-bg border border-komaru-border rounded-lg">
                <span className="text-komaru-text">{req.senderName}</span>
                <div className="flex gap-2">
                  <button className="btn-primary text-sm">Accept</button>
                  <button className="btn-ghost text-sm">Decline</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Friend List */}
      <div className="card p-4">
        <h2 className="text-lg font-bold text-komaru-text mb-4">Your Friends</h2>
        {friends.length === 0 ? (
          <div className="text-center py-8 text-komaru-textMuted">
            You don't have any friends yet. Use the search bar to add some!
          </div>
        ) : (
          <div className="space-y-2">
            {friends.map(friend => (
              <div key={friend.id} className="flex items-center justify-between p-3 bg-komaru-bg border border-komaru-border rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-komaru-accent/20 flex items-center justify-center font-bold text-komaru-accent">
                    {friend.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-medium text-komaru-text">{friend.name}</div>
                    <div className="text-xs text-komaru-textMuted">{friend.online ? 'Online' : 'Offline'}</div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button className="btn-ghost p-2" title="Message">
                    <MessageSquare className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

from typing import Any, Optional
from datetime import datetime, timedelta
import hashlib
import json


class CacheEntry:
    def __init__(self, data: Any, ttl_seconds: int):
        self.data = data
        self.created_at = datetime.now()
        self.ttl_seconds = ttl_seconds
    
    def is_expired(self) -> bool:
        return datetime.now() > self.created_at + timedelta(seconds=self.ttl_seconds)
    
    def is_stale(self, stale_window_seconds: int = 900) -> bool:
        """Check if data is within stale window (can still serve but should refresh)"""
        return datetime.now() > self.created_at + timedelta(seconds=self.ttl_seconds + stale_window_seconds)


class SimpleCache:
    def __init__(self):
        self._cache: dict[str, CacheEntry] = {}
    
    def _make_key(self, prefix: str, params: dict) -> str:
        param_str = json.dumps(params, sort_keys=True)
        hash_val = hashlib.md5(param_str.encode()).hexdigest()[:12]
        return f"{prefix}:{hash_val}"
    
    def get(self, prefix: str, params: dict) -> Optional[Any]:
        key = self._make_key(prefix, params)
        entry = self._cache.get(key)
        
        if entry is None:
            return None
        
        if entry.is_expired():
            del self._cache[key]
            return None
        
        return entry.data
    
    def set(self, prefix: str, params: dict, data: Any, ttl_seconds: int = 300):
        key = self._make_key(prefix, params)
        self._cache[key] = CacheEntry(data, ttl_seconds)
    
    def invalidate(self, prefix: str, params: dict):
        key = self._make_key(prefix, params)
        if key in self._cache:
            del self._cache[key]
    
    def clear(self):
        self._cache.clear()
    
    def count(self) -> int:
        return len(self._cache)
    
    def cleanup_expired(self):
        """Remove all expired entries"""
        keys_to_delete = [
            key for key, entry in self._cache.items() 
            if entry.is_expired()
        ]
        for key in keys_to_delete:
            del self._cache[key]


cache = SimpleCache()

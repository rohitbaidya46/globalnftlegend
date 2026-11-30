using System;
using System.Collections.Generic;
using UnityEngine;

namespace RidgeRush
{
    /// <summary>Minimal component pool: avoids Instantiate/Destroy churn for coins, fuel cans and signs.</summary>
    public class ObjectPool<T> where T : Component
    {
        readonly Func<T> _create;
        readonly Stack<T> _free = new Stack<T>();
        readonly List<T> _all = new List<T>();

        public ObjectPool(Func<T> create, int prewarm = 0)
        {
            _create = create;
            for (int i = 0; i < prewarm; i++)
            {
                var t = Make();
                t.gameObject.SetActive(false);
                _free.Push(t);
            }
        }

        T Make()
        {
            var t = _create();
            _all.Add(t);
            return t;
        }

        public T Get()
        {
            T t = null;
            while (_free.Count > 0 && t == null) t = _free.Pop();
            if (t == null) t = Make();
            t.gameObject.SetActive(true);
            return t;
        }

        public void Release(T t)
        {
            if (t == null) return;
            t.gameObject.SetActive(false);
            _free.Push(t);
        }

        public int CountAll { get { return _all.Count; } }
    }
}

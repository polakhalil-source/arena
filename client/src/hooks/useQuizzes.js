import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';

/** The signed-in user's quizzes. `quizzes` is null until the first answer arrives. */
export function useQuizzes() {
  const [state, setState] = useState({ quizzes: null, error: null });
  const reload = useCallback(async () => {
    try {
      const { quizzes } = await api.get('/quizzes');
      setState({ quizzes, error: null });
    } catch (err) {
      setState((s) => ({ ...s, error: err.message }));
    }
  }, []);
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}

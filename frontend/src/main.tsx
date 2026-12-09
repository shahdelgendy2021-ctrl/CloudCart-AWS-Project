import React from 'react';
import ReactDOM from 'react-dom/client';
import { Amplify } from 'aws-amplify';
import App from './App';
import './style.css';
const env = import.meta.env;
if (env.VITE_COGNITO_USER_POOL_ID && env.VITE_COGNITO_CLIENT_ID && env.VITE_AWS_REGION) {
  Amplify.configure({ Auth: { Cognito: { userPoolId: env.VITE_COGNITO_USER_POOL_ID, userPoolClientId: env.VITE_COGNITO_CLIENT_ID, loginWith: { email: true } } } });
}
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);

import React from 'react';
import {createRoot} from 'react-dom/client';
import {WorldXApp} from './WorldXApp';
import './worldx.css';
createRoot(document.getElementById('root')!).render(<React.StrictMode><WorldXApp/></React.StrictMode>);
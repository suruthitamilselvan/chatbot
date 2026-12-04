import Head from 'next/head';
import 'katex/dist/katex.min.css';
import { AuthProvider } from '../components/AuthProvider';
import '../styles/globals.css';

export default function App({ Component, pageProps }) {
  return (
    <AuthProvider>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Component {...pageProps} />
    </AuthProvider>
  );
}

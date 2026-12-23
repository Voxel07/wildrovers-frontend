import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';

// MUI
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Grid from '@mui/material/Grid';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import BlockIcon from '@mui/icons-material/Block';

interface SignUpValues {
    firstName: string;
    lastName: string;
    userName: string;
    email: string;
    password: string;
    passwordWdh: string;
}

interface SubmitState {
    resCode: number | null;
    /** Error message of a failed registration. */
    resData: string | null;
}

function SignUpForm() {
    const [state, setState] = useState<SubmitState>({ resCode: null, resData: null });
    const [signupEnabled, setSignupEnabled] = useState(true);
    const [signupStatusLoading, setSignupStatusLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        api.get<{ signupEnabled: boolean }>('/user/signup-status')
            .then(res => setSignupEnabled(res.data.signupEnabled))
            .catch(() => setSignupEnabled(true)) // fail open
            .finally(() => setSignupStatusLoading(false));
    }, []);

    const handleSubmit = async (formData: SignUpValues) => {
        await api.put('/user', {
            firstName: formData.firstName,
            lastName: formData.lastName,
            email: formData.email,
            userName: formData.userName,
            password: formData.password
        })
        .then(response => {
            console.log(JSON.stringify(response.data));
            setState({ resCode: response.status, resData: null });
            navigate("/registrieren/erfolgreich", { replace: true, state: { email: formData.email } });
        })
        .catch(error => {
            console.log("Error during registration:", error);
            const data = extractErrorMessage(error);
            setState({ resCode: getErrorStatus(error) || 500, resData: data });
        });
    };

    // Same limits as the backend (UserOrm).
    const validationSchema = yup.object({
        firstName: yup.string().trim().required("Vorname ist erforderlich").max(100, "Höchstens 100 Zeichen"),
        lastName: yup.string().trim().required("Nachname ist erforderlich").max(100, "Höchstens 100 Zeichen"),
        userName: yup.string().trim().required("Benutzername ist erforderlich").min(3, "Mindestens 3 Zeichen").max(50, "Höchstens 50 Zeichen").matches(/^[^@]*$/, "Der Benutzername darf kein @ enthalten"),
        password: yup.string().required("Passwort ist erforderlich").min(8, "Passwort muss min. 8 Zeichen haben").max(256, "Password darf max. 256 Zeichen haben"),
        passwordWdh: yup.string().required("Passwortwiederholung ist erforderlich").oneOf([yup.ref('password')], 'Passwörter müssen übereinstimmen'),
        email: yup.string().required("E-Mail ist erforderlich").email("Muss eine gültige E-Mail-Adresse sein"),
    });

    const { register, handleSubmit: handleFormSubmit, formState: { errors, isSubmitting } } = useForm<SignUpValues>({
        resolver: yupResolver(validationSchema),
        defaultValues: {
            firstName: '',
            lastName: '',
            userName: '',
            email: '',
            password: '',
            passwordWdh: ''
        }
    });

    const onSubmit = async (data: SignUpValues) => {
        await handleSubmit(data);
    };

    const { resCode, resData } = state;

    return (
        <form onSubmit={handleFormSubmit(onSubmit)} className="Form-Container">
            <Box sx={{ mb: 3, mt:3, textAlign: 'center' }}>
                <Typography variant="h4" sx={{ fontFamily: 'Outfit', fontWeight: 800, color: '#f5f5f5', mb: 1 }}>
                    Registrieren
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Erstelle dein Wild Rovers Konto
                </Typography>
            </Box>

            {!signupStatusLoading && !signupEnabled && (
                <Alert
                    severity="error"
                    icon={<BlockIcon />}
                    sx={{ mb: 3, fontWeight: 'bold' }}
                >
                    Die Registrierung ist derzeit deaktiviert. Bitte wende dich an einen Administrator.
                </Alert>
            )}

            <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                        variant="outlined"
                        label="Vorname"
                        type="text"
                        autoComplete="given-name"
                        fullWidth
                        error={!!errors.firstName}
                        helperText={errors.firstName?.message}
                        {...register("firstName")}
                    />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                        variant="outlined"
                        label="Nachname"
                        type="text"
                        autoComplete="family-name"
                        fullWidth
                        error={!!errors.lastName}
                        helperText={errors.lastName?.message}
                        {...register("lastName")}
                    />
                </Grid>
                <Grid size={12}>
                    <TextField
                        variant="outlined"
                        label="Benutzername"
                        type="text"
                        autoComplete="username"
                        fullWidth
                        error={!!errors.userName}
                        helperText={errors.userName?.message}
                        {...register("userName")}
                    />
                </Grid>
                <Grid size={12}>
                    <TextField
                        variant="outlined"
                        label="E-Mail-Adresse"
                        type="email"
                        autoComplete="email"
                        fullWidth
                        error={!!errors.email}
                        helperText={errors.email?.message}
                        {...register("email")}
                    />
                </Grid>
                <Grid size={12}>
                    <TextField
                        variant="outlined"
                        label="Passwort"
                        type="password"
                        autoComplete="new-password"
                        fullWidth
                        error={!!errors.password}
                        helperText={errors.password?.message}
                        {...register("password")}
                    />
                </Grid>
                <Grid size={12}>
                    <TextField
                        variant="outlined"
                        label="Passwort wiederholen"
                        type="password"
                        autoComplete="new-password"
                        fullWidth
                        error={!!errors.passwordWdh}
                        helperText={errors.passwordWdh?.message}
                        {...register("passwordWdh")}
                    />
                </Grid>
                <Grid size={12} sx={{ mt: 2 }}>
                    <Button 
                        variant="contained" 
                        color="primary" 
                        fullWidth 
                        size="large" 
                        disabled={isSubmitting || !signupEnabled || signupStatusLoading} 
                        type="submit"
                        sx={{ py: 1.5, fontWeight: 'bold' }}
                    >
                        Jetzt registrieren
                    </Button>
                </Grid>
                <Grid size={12}>
                    <Stack spacing={2} sx={{ mt: 1 }}>
                        {!!resData && resCode !== null && resCode > 200 ? (
                            <Alert severity={resCode === 429 ? 'warning' : 'error'}>
                                {resData}
                            </Alert>
                        ) : null}
                    </Stack>
                </Grid>
            </Grid>
        </form>
    );
}

export default SignUpForm;
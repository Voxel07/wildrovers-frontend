/**
 * This is the Modal to add a new Topic
 */
import { useState, useEffect, use } from 'react';
import api, { describeError, extractErrorMessage, getErrorStatus } from '../../helper/api';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';

// Feedback
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Grid from '@mui/material/Grid';

// Category name
import TextField from '@mui/material/TextField';

// Button
import Button from '@mui/material/Button';
import { Container, Typography, Box } from '@mui/material';
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import { AlertsContext } from '../../components/utils/AlertsManager';
import useAuth from '../../context/useAuth';
import type { ForumTopic } from '../../types';

/** Answer of GET /treasury/topic and GET /fees/topic. */
interface SpecialTopicInfo {
    exists: boolean;
}

interface AddTopicProps {
    /** Topic to edit; without it a new topic is added to `category`. */
    topicToEdit?: ForumTopic | null;
    category: { id: number; name: string };
    topics?: ForumTopic[];
    /** Closes the dialog. */
    callback: () => void;
    /** Called after an edit was saved. */
    onAddTopic?: () => void;
    /** Called with the topic name before the request, to show it right away. */
    onOptimisticAdd?: (topicName: string) => void;
    onAddTopicSuccess?: (topic: ForumTopic) => void;
    onAddTopicFailure?: () => void;
}

interface TopicFormValues {
    Topic: string;
}

/** Content padding; the surrounding Dialog (see ForumFormDialog) provides size and scrolling. */
const style = {
    p: { xs: 2.5, sm: 4 },
};

const AddTopic = (props: AddTopicProps) => {
    const [error, setError] = useState<string | null>(null);
    const alertsManagerRef = use(AlertsContext);
    const { auth } = useAuth();
    // Vorstand and Admin may make a new topic the Teamkasse or the Mitgliedsbeiträge topic,
    // while there is none of that kind.
    const canCreateTreasury = !props.topicToEdit && (auth.roles === 'Vorstand' || auth.roles === 'Admin');
    const [treasuryTopic, setTreasuryTopic] = useState<SpecialTopicInfo | null>(null);
    const [feesTopic, setFeesTopic] = useState<SpecialTopicInfo | null>(null);
    const [special, setSpecial] = useState<'' | 'TREASURY' | 'FEES'>('');
    // Set when GET /treasury/topic or /fees/topic failed: the special-topic options are then missing.
    const [specialLoadFailed, setSpecialLoadFailed] = useState(false);

    useEffect(() => {
        if (!canCreateTreasury) return;
        api.get<SpecialTopicInfo>('/treasury/topic')
            .then((res) => setTreasuryTopic(res.data))
            .catch(() => { setTreasuryTopic(null); setSpecialLoadFailed(true); });
        api.get<SpecialTopicInfo>('/fees/topic')
            .then((res) => setFeesTopic(res.data))
            .catch(() => { setFeesTopic(null); setSpecialLoadFailed(true); });
    }, [canCreateTreasury]);

    const chooseSpecial = (kind: 'TREASURY' | 'FEES', checked: boolean, defaultName: string) => {
        setSpecial(checked ? kind : '');
        if (checked && !topicName.trim()) {
            setValue('Topic', defaultName, { shouldValidate: true });
        }
    };

    const validationSchema = yup.object({
        Topic: yup.string().required("Name des Themas ist erforderlich").min(3, "Name muss min. 3 Zeichen haben").max(35, "Name darf max. 35 Zeichen haben"),
    });

    const { register, handleSubmit: handleFormSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm<TopicFormValues>({
        resolver: yupResolver(validationSchema),
        defaultValues: {
            Topic: props.topicToEdit ? props.topicToEdit.topic : '',
        }
    });
    const topicName = watch("Topic") || "";

    async function saveTopicToDB(vals: TopicFormValues) {
        const isEdit = !!props.topicToEdit;
        const url = '/forum/topic';
        const data = isEdit ? {
            id: props.topicToEdit!.id,
            topic: vals.Topic
        } : {
            topic: vals.Topic,
            ...(special ? { specialType: special } : {}),
        };
        const method = isEdit ? 'post' : 'put';
        const params = isEdit ? {} : { category: props.category.id };

        try {
            const response = await api<ForumTopic>({
                method,
                url,
                data,
                params
            });

            setError(null);
            alertsManagerRef.current?.showAlert('success', isEdit ? 'Thema erfolgreich aktualisiert' : 'Thema: ' + vals.Topic + ' Erfolgreich erstellt');

            props.callback();
            if (isEdit) {
                props.onAddTopic?.();
            } else if (props.onAddTopicSuccess) {
                props.onAddTopicSuccess(response.data);
            }
        } catch (error) {
            const status = getErrorStatus(error);
            if (status === undefined) {
                setError(describeError(error));
            } else if (status === 401) {
                setError("Nicht angemeldet!");
            } else if (status === 403) {
                setError(extractErrorMessage(error) || "Du bist für diese Aktion nicht berechtigt!");
            } else if (status === 429) {
                setError("Zu viele Anfragen — bitte warte einen Moment.");
            } else {
                setError(extractErrorMessage(error) || "Ein Fehler ist aufgetreten.");
            }
            if (!isEdit && props.onAddTopicFailure) {
                props.onAddTopicFailure();
            }
        }
    }

    const onSubmit = async (data: TopicFormValues) => {
        if (!props.topicToEdit && props.onOptimisticAdd) {
            props.onOptimisticAdd(data.Topic);
        }
        await saveTopicToDB(data);
    };

    return (
        <Container sx={style}>
            <Typography variant="h6" component="h2" sx={{ mb: 3, fontWeight: 'bold' }}>
                {props.topicToEdit ? 'Thema editieren' : `Neues Thema zu ${props.category.name} hinzufügen`}
            </Typography>
            <form onSubmit={handleFormSubmit(onSubmit)} className="Form">
                <TextField
                    variant="outlined"
                    label="Name des Themas"
                    error={!!errors.Topic}
                    helperText={errors.Topic ? `${errors.Topic.message} (${topicName.length}/35)` : `${topicName.length}/35`}
                    // setValue() fills the name for a special topic; the label must move out of the way.
                    slotProps={{ htmlInput: { maxLength: 35 }, inputLabel: { shrink: topicName.length > 0 ? true : undefined } }}
                    {...register("Topic")}
                    sx={{ mb: 3, width: '100%' }}
                />
                {canCreateTreasury && treasuryTopic && !treasuryTopic.exists && (
                    <Box sx={{ mb: 3 }}>
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={special === 'TREASURY'}
                                    onChange={(e) => chooseSpecial('TREASURY', e.target.checked, 'Teamkasse')}
                                />
                            }
                            label="Als Teamkasse-Thema anlegen"
                        />
                        <Typography variant="body2" color="text.secondary" sx={{ ml: 4 }}>
                            Das Thema zeigt die Teamkasse (Bankkonto und PayPal) und hat keine Beiträge.
                            Es kann nur ein Teamkasse-Thema geben.
                        </Typography>
                    </Box>
                )}
                {canCreateTreasury && feesTopic && !feesTopic.exists && (
                    <Box sx={{ mb: 3 }}>
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={special === 'FEES'}
                                    onChange={(e) => chooseSpecial('FEES', e.target.checked, 'Mitgliedsbeiträge')}
                                />
                            }
                            label="Als Mitgliedsbeiträge-Thema anlegen"
                        />
                        <Typography variant="body2" color="text.secondary" sx={{ ml: 4 }}>
                            Jedes Jahr bekommt hier einen Beitrag mit der Liste aller Mitglieder. Mitglieder melden ihre
                            Zahlung, Vorstand oder Admin bestätigen sie; sie wird dann in der Teamkasse gebucht.
                        </Typography>
                    </Box>
                )}
                {canCreateTreasury && specialLoadFailed && (
                    <Alert severity="warning" sx={{ mb: 3 }}>
                        Teamkasse und Mitgliedsbeiträge konnten nicht geladen werden. Das Thema wird als normales Thema angelegt.
                    </Alert>
                )}
                <Grid container sx={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Button onClick={props.callback} color="error"> Abbrechen </Button>
                    <Button disabled={isSubmitting} type="submit">
                        {props.topicToEdit ? 'Speichern' : 'Hinzufügen'}
                    </Button>
                </Grid>
            </form>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', mt: 2 }}>
                <Stack spacing={2}>
                    {error ? <Alert severity="error" style={{ whiteSpace: "pre-wrap" }}>{error}</Alert> : null}
                </Stack>
            </Box>
        </Container>
    );
};

export default AddTopic;

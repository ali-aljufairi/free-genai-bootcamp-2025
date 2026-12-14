using Jellyfin.Plugin.Sorami.Clips;
using Jellyfin.Plugin.Sorami.Library;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Controller;
using MediaBrowser.Controller.MediaEncoding;
using MediaBrowser.Controller.Plugins;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyfin.Plugin.Sorami;

/// <summary>Registers the plugin's services with Jellyfin.</summary>
public sealed class PluginServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection
            .AddHttpClient(SoramiClient.HttpClientName, client => client.Timeout = TimeSpan.FromMinutes(2))
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { AllowAutoRedirect = false });

        // Clips live in Jellyfin's data folder, not the plugin folder, so they survive plugin updates.
        serviceCollection.AddSingleton(services =>
            new ClipFiles(Path.Combine(services.GetRequiredService<IApplicationPaths>().DataPath, "sorami")));
        serviceCollection.AddSingleton<IClipCutter>(services =>
            new FfmpegClipCutter(() => services.GetRequiredService<IMediaEncoder>().EncoderPath));
        serviceCollection
            .AddHttpClient(SpeechTranscriber.ClientName, client =>
            {
                client.Timeout = TimeSpan.FromMinutes(2);
                client.MaxResponseContentBufferSize = 64 * 1024;
            })
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
            {
                AllowAutoRedirect = false,
                UseCookies = false,
                UseProxy = false,
            });
        serviceCollection.AddSingleton<ITranscriber>(services =>
            new SpeechTranscriber(services.GetRequiredService<IHttpClientFactory>(),
                () => services.GetRequiredService<IMediaEncoder>().EncoderPath));
        serviceCollection.AddSingleton<ISoramiClient, SoramiClient>();
        serviceCollection.AddSingleton<IMediaLibrary, JellyfinLibrary>();
        serviceCollection.AddSingleton<ClipSync>();
    }
}
